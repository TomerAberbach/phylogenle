import { chunk } from './chunk.ts'
import { fetchWithRetries } from './fetch-with-retries.ts'

/** Looks up which article each title leads to, in batches */
export const fetchArticles = async (
  titles: readonly string[],
): Promise<Map<string, Article>> => {
  const articles = new Map<string, Article>()
  for (const batch of chunk([...new Set(titles)], MAX_TITLES_PER_QUERY)) {
    for (const [title, article] of readArticles(
      batch,
      await queryPageProps(batch),
    )) {
      articles.set(title, article)
    }
  }
  return articles
}

/**
 * Reads which English Wikipedia article each title leads to, following
 * redirects, from the API's response. A disambiguation page or a page without
 * a Wikidata item, such as a missing one, leads nowhere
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
    if (page && item && page.pageprops?.disambiguation === undefined) {
      articles.set(title, { title: page.title.replaceAll(` `, `_`), item })
    }
  }
  return articles
}

/**
 * Queries whether each titled page, after redirects, is a disambiguation page
 * and which Wikidata item it has
 */
const queryPageProps = (titles: readonly string[]): Promise<QueryResponse> => {
  const params = new URLSearchParams({
    action: `query`,
    format: `json`,
    formatversion: `2`,
    redirects: `1`,
    prop: `pageprops`,
    ppprop: `disambiguation|wikibase_item`,
    titles: titles.join(`|`),
    // Asks the API to refuse the request while its replicas lag, as it asks
    // of clients nobody waits on
    maxlag: `5`,
  })
  return fetchWithRetries(`${ENDPOINT}?${params}`, {}, `Wikipedia`, body => {
    try {
      const response = JSON.parse(body) as QueryResponse
      // A lagging API asks to retry after its Retry-After header's seconds
      return response.error?.code === `maxlag` ? undefined : response
    } catch {
      return undefined
    }
  })
}

/** An English Wikipedia article, by title with underscores, and its item */
export type Article = { title: string; item: string }

type QueryResponse = {
  error?: { code: string }
  query?: {
    normalized?: { from: string; to: string }[]
    redirects?: { from: string; to: string }[]
    pages?: {
      title: string
      pageprops?: { disambiguation?: string; wikibase_item?: string }
    }[]
  }
}

const ENDPOINT = `https://en.wikipedia.org/w/api.php`
/** The most titles the API takes in one query from a client without an account */
const MAX_TITLES_PER_QUERY = 50
