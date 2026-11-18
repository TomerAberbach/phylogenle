import { setTimeout as sleep } from 'node:timers/promises'
import { parseTsv } from './tsv.ts'

const ENDPOINT = `https://query.wikidata.org/sparql`
const ATTEMPTS = 3

// Runs a query on the Wikidata Query Service and returns its rows, retrying
// when the service is busy or cuts its response short
export const querySparql = async (query: string): Promise<string[][]> => {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(ENDPOINT, {
      method: `POST`,
      headers: {
        accept: `text/tab-separated-values`,
        'user-agent': `phylogenle-data-pipeline`,
      },
      body: new URLSearchParams({ query }),
    })
    const text = await response.text()
    const rows = response.ok ? parseSparqlTsv(text) : undefined
    if (rows) {
      return rows
    }
    const message = response.ok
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

// Reads the service's tab-separated results, without the header row, or
// undefined when a row lacks some of the header's columns, as in a response
// cut short
export const parseSparqlTsv = (tsv: string): string[][] | undefined => {
  const columns = tsv.slice(0, tsv.indexOf(`\n`)).split(`\t`).length
  const rows = parseTsv(tsv)
  return rows.every(row => row.length === columns)
    ? rows.map(row => row.map(readTerm))
    : undefined
}

// Reads an IRI, such as `<http://www.wikidata.org/entity/Q140>`, as its last
// path segment, decoded, and a literal, such as `"Lion"@en`, as its text
const readTerm = (term: string): string => {
  if (term.startsWith(`<`)) {
    const iri = term.slice(1, -1)
    return decodeURIComponent(iri.slice(iri.lastIndexOf(`/`) + 1))
  }
  return term.startsWith(`"`)
    ? term
        .slice(1, term.lastIndexOf(`"`))
        .replaceAll(/\\(?<char>.)/gu, (_, char: string) =>
          char === `t` ? `\t` : char === `n` ? `\n` : char,
        )
    : term
}
