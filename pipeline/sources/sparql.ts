import { chunk } from './chunk.ts'
import { fetchWithRetries } from './fetch-with-retries.ts'

/**
 * Runs `run` on the values in batches small enough for one query's VALUES
 * clause, one batch at a time, logging each batch's range after `label`
 */
export const forEachQueryBatch = async <T>(
  values: readonly T[],
  label: string,
  run: (batch: T[]) => Promise<void>,
): Promise<void> => {
  for (const [index, batch] of chunk(values, MAX_VALUES_PER_QUERY).entries()) {
    const start = index * MAX_VALUES_PER_QUERY
    console.log(`${label} ${start + 1} to ${start + batch.length}`)
    await run(batch)
  }
}

/**
 * The service stops a query after 60 s, so a query that lists more values than
 * this in a VALUES clause risks running out of time
 */
const MAX_VALUES_PER_QUERY = 5000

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

/**
 * Reads the service's JSON results as rows of values in the order of the
 * query's variables, or undefined when the JSON is incomplete. A response cut
 * short is incomplete JSON, and so is one that ends in the error the service
 * appends when a query runs out of time after its results began
 */
export const parseSparqlJson = (json: string): string[][] | undefined => {
  type SparqlResults = {
    head: { vars: string[] }
    results: { bindings: Record<string, { type: string; value: string }>[] }
  }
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

const ENDPOINT = `https://query.wikidata.org/sparql`
