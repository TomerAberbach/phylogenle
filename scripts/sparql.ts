import { fetchWithRetries } from './fetch-with-retries.ts'

const ENDPOINT = `https://query.wikidata.org/sparql`

/**
 * The service stops a query after 60 s, so a query that lists more values than
 * this in a VALUES clause risks running out of time
 */
export const MAX_VALUES_PER_QUERY = 5000

/**
 * Runs a query on the Wikidata Query Service and returns its rows, retrying
 * when the service is busy or cuts its response short
 */
export const querySparql = (query: string): Promise<string[][]> =>
  fetchWithRetries(
    ENDPOINT,
    {
      method: `POST`,
      headers: { accept: `application/sparql-results+json` },
      body: new URLSearchParams({ query }),
    },
    `Wikidata`,
    parseSparqlJson,
  )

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
