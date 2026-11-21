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
import { findOrganismItems } from '../pipeline/sources/wikidata.ts'
import { fetchArticles } from '../pipeline/sources/wikipedia.ts'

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

/**
 * The first found article, by the order of `titles`, about an organism, or an
 * empty string
 */
const findOrganismArticle = (
  titles: string[],
  found: ReadonlyMap<string, { item: string; title: string }>,
  organismItems: ReadonlySet<string>,
): string =>
  titles
    .map(title => found.get(title))
    .find(article => article && organismItems.has(article.item))?.title ?? ``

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
  cachedArticle ?? findOrganismArticle(titles, found, organismItems),
])
writeTsv(WIKIPEDIA_ARTICLES_PATH, [`ott`, `titles`, `article`], rows)
console.log(
  `${rows.filter(row => row[2]).length} of ${rows.length} have an article`,
)
