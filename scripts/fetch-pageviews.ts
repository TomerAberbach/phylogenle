// Fetches 12 months of English Wikipedia pageviews for every article in the
// Wikidata taxa file, into data/raw/pageviews.tsv. Appends as it goes, so a
// rerun fetches only the articles still missing
import { appendFileSync, existsSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { PAGEVIEWS_PATH, WIKIDATA_TAXA_PATH } from './paths.ts'
import { readTsv, writeTsv } from './tsv.ts'

const CONCURRENCY = 8
const FLUSH_EVERY = 500

const toTimestamp = (date: Date): string =>
  `${date.toISOString().slice(0, 10).replaceAll(`-`, ``)}00`

// The 12 whole months before this one
const now = new Date()
const START = toTimestamp(
  new Date(Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), 1)),
)
const END = toTimestamp(
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)),
)

const fetchViews = async (title: string): Promise<number> => {
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${encodeURIComponent(title)}/monthly/${START}/${END}`
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, {
      headers: { 'user-agent': `phylogenle-data-pipeline` },
    })
    if (response.ok) {
      const { items } = (await response.json()) as {
        items: { views: number }[]
      }
      return items.reduce((total, { views }) => total + views, 0)
    }
    await response.body?.cancel()
    // Articles without views in the range respond with 404
    if (response.status === 404) {
      return 0
    }
    if (attempt === 5) {
      throw new Error(`${url} responded with ${response.status}`)
    }
    await sleep(2000 * attempt)
  }
}

if (!existsSync(PAGEVIEWS_PATH)) {
  writeTsv(PAGEVIEWS_PATH, [`article`, `views`], [])
}
const fetched = new Set(readTsv(PAGEVIEWS_PATH).map(([article]) => article))
const pending = [
  ...new Set(readTsv(WIKIDATA_TAXA_PATH).map(row => row[5]!)),
].filter(article => article && !fetched.has(article))
console.log(`Fetching views for ${pending.length} articles, ${START} to ${END}`)

let buffer: string[] = []
let done = 0
const flush = () => {
  if (buffer.length > 0) {
    appendFileSync(PAGEVIEWS_PATH, buffer.join(``))
    buffer = []
  }
}
const work = async (articles: string[]): Promise<void> => {
  for (let article = articles.pop(); article; article = articles.pop()) {
    buffer.push(`${article}\t${await fetchViews(article)}\n`)
    done++
    if (buffer.length >= FLUSH_EVERY) {
      flush()
      console.log(`${done} of ${pending.length}`)
    }
  }
}
const queue = [...pending]
try {
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => work(queue)),
  )
} finally {
  flush()
}
console.log(`Saved views for ${done} articles`)
