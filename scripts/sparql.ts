import { setTimeout as sleep } from 'node:timers/promises'

const ENDPOINT = `https://query.wikidata.org/sparql`
const ATTEMPTS = 3

/**
 * The service stops a query after 60 s, so a query that lists more values than
 * this in a VALUES clause risks running out of time
 */
export const MAX_VALUES_PER_QUERY = 5000

/**
 * Runs a query on the Wikidata Query Service and returns its rows, retrying
 * when the service is busy or cuts its response short
 */
export const querySparql = async (query: string): Promise<string[][]> => {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(ENDPOINT, {
      method: `POST`,
      headers: {
        accept: `application/sparql-results+json`,
        'user-agent': `phylogenle-data-pipeline`,
      },
      body: new URLSearchParams({ query }),
    })
    // Rejects when the connection closes before the body ends
    const text = await response.text().catch(() => undefined)
    const rows =
      response.ok && text !== undefined ? parseSparqlJson(text) : undefined
    if (rows) {
      return rows
    }
    const message =
      response.ok || text === undefined
        ? `Wikidata cut its response short`
        : `Wikidata responded with ${response.status}: ${text.slice(0, 200)}`
    const isBusy =
      response.ok || response.status === 429 || response.status >= 500
    if (!isBusy || attempt === ATTEMPTS) {
      throw new Error(message)
    }
    console.warn(`${message}. Retrying`)
    await sleep(10_000 * attempt)
  }
}

type SparqlResults = {
  head: { vars: string[] }
  results: { bindings: Record<string, { type: string; value: string }>[] }
}

/**
 * Reads the service's JSON results as rows of values in the order of the
 * query's variables, or undefined when the JSON is incomplete. A response cut
 * short is incomplete JSON, and so is one that ends in the error the service
 * appends when a query runs out of time after its results began
 */
export const parseSparqlJson = (json: string): string[][] | undefined => {
  let results: SparqlResults
  try {
    results = JSON.parse(json) as SparqlResults
  } catch {
    return undefined
  }
  const { vars } = results.head
  return results.results.bindings.map(binding =>
    vars.map(variable => readTerm(binding[variable])),
  )
}

/**
 * Reads an IRI, such as `http://www.wikidata.org/entity/Q140`, as its last
 * path segment, decoded, and an unbound variable as empty
 */
const readTerm = (
  term: { type: string; value: string } | undefined,
): string => {
  if (!term) {
    return ``
  }
  const { type, value } = term
  return type === `uri`
    ? decodeURIComponent(value.slice(value.lastIndexOf(`/`) + 1))
    : value
}
