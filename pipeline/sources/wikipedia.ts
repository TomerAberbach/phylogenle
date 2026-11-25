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
      await queryPages(batch, {
        prop: `pageprops`,
        ppprop: `disambiguation|wikibase_item`,
      }),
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
  const articles = new Map<string, Article>()
  for (const title of titles) {
    const page = findPage(title, response)
    const item = page?.pageprops?.wikibase_item
    if (page && item && page.pageprops?.disambiguation === undefined) {
      articles.set(title, { title: page.title.replaceAll(` `, `_`), item })
    }
  }
  return articles
}

/**
 * Fetches the plain-text introduction of each article, by title with
 * underscores, in batches
 */
export const fetchIntros = async (
  titles: readonly string[],
): Promise<Map<string, string>> => {
  const intros = new Map<string, string>()
  for (const batch of chunk([...new Set(titles)], MAX_INTROS_PER_QUERY)) {
    for (const [title, intro] of readIntros(
      batch,
      await queryPages(batch, {
        prop: `extracts`,
        exintro: `1`,
        explaintext: `1`,
        exlimit: String(MAX_INTROS_PER_QUERY),
      }),
    )) {
      intros.set(title, intro)
    }
  }
  return intros
}

/**
 * Reads each title's introduction from the API's response, following
 * normalized titles and redirects. A missing page has none
 */
export const readIntros = (
  titles: readonly string[],
  response: QueryResponse,
): Map<string, string> => {
  const intros = new Map<string, string>()
  for (const title of titles) {
    const extract = findPage(title, response)?.extract?.trim()
    if (extract) {
      intros.set(title, extract)
    }
  }
  return intros
}

/** The page a title leads to, after normalization and redirects */
const findPage = (
  title: string,
  {
    query: { normalized = [], redirects = [], pages = [] } = {},
  }: QueryResponse,
): Page | undefined => {
  const follow = (steps: { from: string; to: string }[], from: string) =>
    steps.find(step => step.from === from)?.to ?? from
  // The API spaces a title's underscores without always saying so
  const spaced = follow(normalized, title).replaceAll(`_`, ` `)
  const target = follow(redirects, spaced)
  return pages.find(page => page.title === target)
}

/**
 * Queries the titled pages, after redirects. Throws on the API's errors, which
 * would read as missing pages
 */
const queryPages = async (
  titles: readonly string[],
  params: Record<string, string>,
): Promise<QueryResponse> => {
  const search = new URLSearchParams({
    action: `query`,
    format: `json`,
    formatversion: `2`,
    redirects: `1`,
    ...params,
    titles: titles.join(`|`),
    // Asks the API to refuse the request while its replicas lag, as it asks
    // of clients nobody waits on
    maxlag: `5`,
  })
  const response = await fetchWithRetries(
    `${ENDPOINT}?${search}`,
    {},
    `Wikipedia`,
    body => {
      try {
        const parsed = JSON.parse(body) as QueryResponse
        // A lagging API asks to retry after its Retry-After header's seconds
        return parsed.error?.code === `maxlag` ? undefined : parsed
      } catch {
        return undefined
      }
    },
  )
  if (response.error) {
    throw new Error(`Wikipedia refused the query: ${response.error.code}`)
  }
  return response
}

/** An English Wikipedia article, by title with underscores, and its item */
export type Article = { title: string; item: string }

type QueryResponse = {
  error?: { code: string }
  query?: {
    normalized?: { from: string; to: string }[]
    redirects?: { from: string; to: string }[]
    pages?: Page[]
  }
}

type Page = {
  title: string
  pageprops?: { disambiguation?: string; wikibase_item?: string }
  extract?: string
}

const ENDPOINT = `https://en.wikipedia.org/w/api.php`
/** The most titles the API takes in one query from a client without an account */
const MAX_TITLES_PER_QUERY = 50
/** The most introductions the API returns for one query */
const MAX_INTROS_PER_QUERY = 20
