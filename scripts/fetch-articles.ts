// Looks up an English Wikipedia article by name for each accepted Candidate
// whose Wikidata items have none, into data/raw/wikipedia-articles.tsv. Such
// Candidates are mostly clades with Suggested names, which have no item, and
// items for synonyms, such as Bufo marinus for cane toads. Takes only an
// article about organisms. Looks up only Candidates it hasn't, or whose names
// changed since
import {
  readCandidates,
  readVerdicts,
  readWikipediaArticles,
} from '../pipeline/files/data-files.ts'
import { WIKIPEDIA_ARTICLES_PATH } from '../pipeline/files/paths.ts'
import { writeTsv } from '../pipeline/files/tsv.ts'
import { isMadeUpName } from '../pipeline/names/gaps.ts'
import type { AcceptedVerdict } from '../pipeline/names/verdicts.ts'
import { chunk } from '../pipeline/sources/chunk.ts'
import {
  MAX_VALUES_PER_QUERY,
  querySparql,
} from '../pipeline/sources/sparql.ts'
import { fetchArticles } from '../pipeline/sources/wikipedia.ts'

/**
 * Wikidata classes of articles about organisms: a taxon, a fossil taxon, a
 * clade, and a group known by a common name. An article in none, such as
 * candy for "Mints", is about something else
 */
const ORGANISM_CLASSES = [`Q16521`, `Q23038290`, `Q713623`, `Q55983715`]

const findOrganismItems = async (items: string[]): Promise<Set<string>> => {
  const found = new Set<string>()
  for (const batch of chunk(items, MAX_VALUES_PER_QUERY)) {
    const rows = await querySparql(`
      SELECT DISTINCT ?item WHERE {
        VALUES ?item { ${batch.map(item => `wd:${item}`).join(` `)} }
        VALUES ?class { ${ORGANISM_CLASSES.map(item => `wd:${item}`).join(` `)} }
        ?item wdt:P31 ?class .
      }`)
    for (const [item] of rows) {
      found.add(item!)
    }
  }
  return found
}

/** Separates the names tried in the file's column */
const SEPARATOR = `|`

/**
 * Each accepted Candidate without an article, with the names to try in
 * order: its Display name, its Aliases, and its scientific name, unless the
 * pipeline made that up
 */
const listCandidatesWithoutArticles = (): {
  ott: number
  titles: string[]
}[] => {
  const withArticles = new Set(
    readCandidates()
      .filter(({ article }) => article)
      .map(({ ott }) => ott),
  )
  return readVerdicts()
    .values()
    .filter(
      (verdict): verdict is AcceptedVerdict =>
        verdict.accept && !withArticles.has(verdict.ott),
    )
    .map(verdict => ({
      ott: verdict.ott,
      titles: [
        ...new Set([
          verdict.displayName,
          ...verdict.aliases,
          ...(isMadeUpName(verdict.taxonName) ? [] : [verdict.taxonName]),
        ]),
      ].filter(title => !title.includes(SEPARATOR)),
    }))
    .toArray()
}

const cached = readWikipediaArticles()
const wanted = listCandidatesWithoutArticles().map(({ ott, titles }) => {
  const joined = titles.join(SEPARATOR)
  const cachedRow = cached.get(ott)
  return {
    ott,
    titles,
    joined,
    cachedArticle: cachedRow?.titles === joined ? cachedRow.article : undefined,
  }
})
const pending = wanted.filter(
  ({ cachedArticle }) => cachedArticle === undefined,
)
console.log(`Looking up articles for ${pending.length} Candidates`)

const found = await fetchArticles(pending.flatMap(({ titles }) => titles))
const organismItems = await findOrganismItems([
  ...new Set(found.values().map(({ item }) => item)),
])
const rows = wanted.map(({ ott, titles, joined, cachedArticle }) => [
  String(ott),
  joined,
  cachedArticle ??
    titles
      .map(title => found.get(title))
      .find(article => article && organismItems.has(article.item))?.title ??
    ``,
])
writeTsv(WIKIPEDIA_ARTICLES_PATH, [`ott`, `titles`, `article`], rows)
console.log(
  `${rows.filter(row => row[2]).length} of ${rows.length} have an article`,
)
