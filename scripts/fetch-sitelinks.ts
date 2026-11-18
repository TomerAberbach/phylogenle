// Fetches how many Wikimedia sites have a page on each Wikidata taxon, into
// data/raw/sitelinks.tsv, as a measure of how well known the taxon is.
// Wikipedia's pageviews would be closer, but its API limits clients without an
// account to a pace that would take hours. Fetches only taxa it hasn't
// fetched before
import { appendFileSync, existsSync } from 'node:fs'
import { SITELINKS_PATH, WIKIDATA_TAXA_PATH } from './paths.ts'
import { querySparql } from './sparql.ts'
import { readTsv, writeTsv } from './tsv.ts'

// The service answers a query in at most 60 s
const BATCH_SIZE = 5000

if (!existsSync(SITELINKS_PATH)) {
  writeTsv(SITELINKS_PATH, [`item`, `sitelinks`], [])
}
const fetched = new Set(readTsv(SITELINKS_PATH).map(([item]) => item!))
const pending = [
  ...new Set(readTsv(WIKIDATA_TAXA_PATH).map(([item]) => item!)).difference(
    fetched,
  ),
]
console.log(`Fetching sitelinks for ${pending.length} taxa`)

for (let start = 0; start < pending.length; start += BATCH_SIZE) {
  const batch = pending.slice(start, start + BATCH_SIZE)
  console.log(`Taxa ${start + 1} to ${start + batch.length}`)
  const rows = await querySparql(`
    SELECT ?item ?sitelinks WHERE {
      VALUES ?item { ${batch.map(item => `wd:${item}`).join(` `)} }
      ?item wikibase:sitelinks ?sitelinks .
    }`)
  appendFileSync(
    SITELINKS_PATH,
    rows.map(([item, sitelinks]) => `${item}\t${sitelinks}\n`).join(``),
  )
}
console.log(`Done`)
