import { setTimeout as sleep } from 'node:timers/promises'

const ENDPOINT = `https://query.wikidata.org/sparql`
const ATTEMPTS = 3

// Runs a query on the Wikidata Query Service and returns its rows, retrying
// when the service is busy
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
    if (response.ok) {
      return parseSparqlTsv(await response.text())
    }
    const message = `Wikidata responded with ${response.status}: ${(await response.text()).slice(0, 200)}`
    const isBusy = response.status === 429 || response.status >= 500
    if (!isBusy || attempt === ATTEMPTS) {
      throw new Error(message)
    }
    console.warn(`${message}. Retrying`)
    await sleep(10_000 * attempt)
  }
}

// Reads the service's tab-separated results, without the header row
export const parseSparqlTsv = (tsv: string): string[][] =>
  tsv
    .split(`\n`)
    .slice(1)
    .filter(line => line !== ``)
    .map(line => line.split(`\t`).map(readTerm))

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
