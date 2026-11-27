// Looks up an English Wikipedia article by name for each accepted Candidate
// whose Wikidata items have none, into data/raw/wikipedia-articles.tsv. Such
// Candidates are mostly clades with Suggested names, which have no item, and
// items for synonyms, such as Bufo marinus for cane toads. Takes only an
// article about organisms, with its item's sitelinks. Looks up only Candidates
// it hasn't, or whose names changed since
import {
  readCandidates,
  readVerdicts,
  readWikipediaArticles,
} from '../pipeline/files/data-files.ts'
import { WIKIPEDIA_ARTICLES_PATH } from '../pipeline/files/paths.ts'
import { writeTsv } from '../pipeline/files/tsv.ts'
import { isMadeUpName } from '../pipeline/names/gaps.ts'
import type { AcceptedVerdict } from '../pipeline/names/verdicts.ts'
import { forEachQueryBatch } from '../pipeline/sources/sparql.ts'
import {
  fetchSitelinks,
  findOrganismItems,
} from '../pipeline/sources/wikidata.ts'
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
      ],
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

/** How many Wikimedia sites cover each article's subject, by article */
const fetchArticleSitelinks = async (
  titles: string[],
): Promise<Map<string, number>> => {
  const items = await fetchArticles(titles)
  const counts = new Map<string, number>()
  await forEachQueryBatch(
    [...new Set(items.values().map(({ item }) => item))],
    `Articles`,
    async batch => {
      for (const [item, count] of await fetchSitelinks(batch)) {
        counts.set(item, count)
      }
    },
  )
  return new Map(
    items.entries().map(([title, { item }]) => [title, counts.get(item) ?? 0]),
  )
}

const cached = readWikipediaArticles()
const wanted = listCandidatesWithoutArticles().map(({ ott, titles }) => {
  const joined = titles.join(SEPARATOR)
  const cachedRow = cached.get(ott)
  return {
    ott,
    titles,
    joined,
    cachedRow: cachedRow?.titles === joined ? cachedRow : undefined,
  }
})
const pending = wanted.filter(({ cachedRow }) => cachedRow === undefined)
console.log(`Looking up articles for ${pending.length} Candidates`)

const found = await fetchArticles(pending.flatMap(({ titles }) => titles))
const organismItems = await findOrganismItems([
  ...new Set(found.values().map(({ item }) => item)),
])
const resolved = wanted.map(({ ott, titles, joined, cachedRow }) => ({
  ott,
  joined,
  article:
    cachedRow?.article ?? findOrganismArticle(titles, found, organismItems),
  cachedSitelinks: cachedRow?.sitelinks ?? 0,
}))
const sitelinks = await fetchArticleSitelinks(
  resolved
    .filter(({ article, cachedSitelinks }) => article && cachedSitelinks === 0)
    .map(({ article }) => article),
)
const rows = resolved.map(({ ott, joined, article, cachedSitelinks }) => [
  String(ott),
  joined,
  article,
  String(sitelinks.get(article) ?? cachedSitelinks),
])
writeTsv(
  WIKIPEDIA_ARTICLES_PATH,
  [`ott`, `titles`, `article`, `sitelinks`],
  rows,
)
console.log(
  `${rows.filter(row => row[2]).length} of ${rows.length} have an article`,
)
