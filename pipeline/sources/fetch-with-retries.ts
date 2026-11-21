import { setTimeout as sleep } from 'node:timers/promises'

const ATTEMPTS = 3

/**
 * Fetches a URL and reads its body with `read`, retrying with backoff when the
 * service is busy or cuts its response short. `read` returns undefined for a
 * body cut short. The service's name goes in the errors
 */
export const fetchWithRetries = async <T>(
  url: string,
  init: RequestInit,
  serviceName: string,
  read: (body: string) => T | undefined,
): Promise<T> => {
  const headers = new Headers(init.headers)
  headers.set(`user-agent`, `phylogenle-data-pipeline`)
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, { ...init, headers })
    // Rejects when the connection closes before the body ends
    const body = await response.text().catch(() => undefined)
    const value = response.ok && body !== undefined ? read(body) : undefined
    if (value !== undefined) {
      return value
    }
    const message =
      response.ok || body === undefined
        ? `${serviceName} cut its response short`
        : `${serviceName} responded with ${response.status}: ${body.slice(0, 200)}`
    const isBusy =
      response.ok || response.status === 429 || response.status >= 500
    if (!isBusy || attempt === ATTEMPTS) {
      throw new Error(message)
    }
    console.warn(`${message}. Retrying`)
    await sleep(10_000 * attempt)
  }
}
