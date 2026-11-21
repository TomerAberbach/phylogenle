import { setTimeout as sleep } from 'node:timers/promises'
import { chunk } from './chunk.ts'

const ENDPOINT = `https://en.wikipedia.org/w/api.php`
const ATTEMPTS = 3
/** The most titles the API takes in one query from a client without an account */
const MAX_TITLES_PER_QUERY = 50

type QueryResponse = {
  query?: {
    normalized?: { from: string; to: string }[]
    redirects?: { from: string; to: string }[]
    pages?: {
      title: string
      missing?: boolean
      invalid?: boolean
      pageprops?: { disambiguation?: string; wikibase_item?: string }
    }[]
  }
}

/** An English Wikipedia article, by title with underscores, and its item */
export type Article = { title: string; item: string }

/**
 * Reads which English Wikipedia article each title leads to, following
 * redirects, from the API's response. A missing page, a disambiguation page,
 * or a page without a Wikidata item leads nowhere
 */
export const readArticles = (
  titles: readonly string[],
  response: QueryResponse,
): Map<string, Article> => {
  const { normalized = [], redirects = [], pages = [] } = response.query ?? {}
  const normalizedTitles = new Map(normalized.map(({ from, to }) => [from, to]))
  const redirectTargets = new Map(redirects.map(({ from, to }) => [from, to]))
  const articles = new Map<string, Article>()
  for (const title of titles) {
    const normalizedTitle = normalizedTitles.get(title) ?? title
    const target = redirectTargets.get(normalizedTitle) ?? normalizedTitle
    const page = pages.find(candidate => candidate.title === target)
    const item = page?.pageprops?.wikibase_item
    if (
      page &&
      item &&
      !page.missing &&
      !page.invalid &&
      page.pageprops?.disambiguation === undefined
    ) {
      articles.set(title, { title: page.title.replaceAll(` `, `_`), item })
    }
  }
  return articles
}

/** Looks up which article each title leads to, in batches */
export const fetchArticles = async (
  titles: readonly string[],
): Promise<Map<string, Article>> => {
  const articles = new Map<string, Article>()
  for (const batch of chunk([...new Set(titles)], MAX_TITLES_PER_QUERY)) {
    const params = new URLSearchParams({
      action: `query`,
      format: `json`,
      formatversion: `2`,
      redirects: `1`,
      prop: `pageprops`,
      ppprop: `disambiguation|wikibase_item`,
      titles: batch.join(`|`),
    })
    for (const [title, article] of readArticles(
      batch,
      await queryWikipedia(params),
    )) {
      articles.set(title, article)
    }
  }
  return articles
}

const queryWikipedia = async (
  params: URLSearchParams,
): Promise<QueryResponse> => {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(`${ENDPOINT}?${params}`, {
      headers: { 'user-agent': `phylogenle-data-pipeline` },
    })
    if (response.ok) {
      return (await response.json()) as QueryResponse
    }
    const message = `Wikipedia responded with ${response.status}`
    if (response.status !== 429 && response.status < 500) {
      throw new Error(message)
    }
    if (attempt === ATTEMPTS) {
      throw new Error(message)
    }
    console.warn(`${message}. Retrying`)
    await sleep(10_000 * attempt)
  }
}
