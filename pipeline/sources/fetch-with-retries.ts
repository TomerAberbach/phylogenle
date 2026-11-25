import { setTimeout as sleep } from 'node:timers/promises'

/**
 * Fetches a Wikimedia URL and reads its body with `read`, retrying with backoff when the
 * connection fails or the service is busy or cuts its response short, and
 * waiting as long as a busy service asks. Requests to one service go at most
 * one a second. `read` returns undefined for a body cut short or one asking to
 * retry. The service's name goes in the errors
 */
export const fetchWithRetries = async <T>(
  url: string,
  init: RequestInit,
  serviceName: string,
  read: (body: string) => T | undefined,
): Promise<T> => {
  const headers = new Headers(init.headers)
  headers.set(`user-agent`, writeUserAgent())
  for (let attempt = 1; ; attempt++) {
    await waitForTurn(serviceName)
    const response = await fetch(url, { ...init, headers }).catch(
      (error: unknown) => error,
    )
    if (!(response instanceof Response)) {
      // The connection failed before a response, such as on a reset or a
      // failed DNS lookup
      const message = `${serviceName} couldn't be reached: ${String(response)}`
      if (attempt === ATTEMPTS) {
        throw new Error(message)
      }
      console.warn(`${message}. Retrying`)
      await sleep(waitBeforeRetry(undefined, attempt))
      continue
    }
    // Rejects when the connection closes before the body ends
    const body = await response.text().catch(() => undefined)
    const value = response.ok && body !== undefined ? read(body) : undefined
    if (value !== undefined) {
      return value
    }
    const message =
      body === undefined
        ? `${serviceName} cut its response short`
        : response.ok
          ? `${serviceName} sent a response cut short or asked to retry`
          : `${serviceName} responded with ${response.status}: ${body.slice(0, 200)}`
    const isBusy =
      response.ok || response.status === 429 || response.status >= 500
    if (!isBusy || attempt === ATTEMPTS) {
      throw new Error(message)
    }
    console.warn(`${message}. Retrying`)
    await sleep(waitBeforeRetry(response, attempt))
  }
}

/**
 * Names the pipeline and how to reach its maintainer, as Wikimedia's
 * User-Agent policy asks. A client without contact details gets a far lower
 * rate limit. Throws without a contact. Only Wikimedia gets it
 */
const writeUserAgent = (): string => {
  const contact = process.env.WIKIMEDIA_CONTACT
  if (!contact) {
    throw new Error(
      `Set WIKIMEDIA_CONTACT in .env to the contact to send Wikimedia`,
    )
  }
  return `phylogenle-data-pipeline/1.0 (${contact})`
}

/**
 * Waits until `MIN_REQUEST_INTERVAL` has passed since the last request to the
 * service, so the pipeline stays within the rate limits of Wikimedia's APIs
 */
const waitForTurn = async (serviceName: string): Promise<void> => {
  const last = lastRequestTimes.get(serviceName) ?? 0
  const wait = last + MIN_REQUEST_INTERVAL - performance.now()
  // Claimed before the wait, so concurrent callers queue one interval apart
  lastRequestTimes.set(serviceName, performance.now() + Math.max(0, wait))
  if (wait > 0) {
    await sleep(wait)
  }
}

/** When each service last received a request, by `performance.now()` */
const lastRequestTimes = new Map<string, number>()

/**
 * The least time between two requests to one service, in milliseconds. It
 * keeps the pipeline under Wikimedia's 200 requests a minute for a client
 * with contact details in its User-Agent
 */
const MIN_REQUEST_INTERVAL = 1000

/**
 * How long to wait before the next attempt: as long as the service's
 * `Retry-After` header asks, in seconds, or else longer after each attempt
 */
const waitBeforeRetry = (
  response: Response | undefined,
  attempt: number,
): number => {
  const seconds = Number(response?.headers.get(`retry-after`))
  return Number.isFinite(seconds) && seconds > 0
    ? seconds * 1000
    : 10_000 * attempt
}

const ATTEMPTS = 6
