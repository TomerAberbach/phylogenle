// Fetches how many Wikimedia sites have a page on each Wikidata taxon, into
// data/raw/sitelinks.tsv, as a measure of how well known the taxon is.
// Wikipedia's pageviews would be closer, but its API limits clients without an
// account to a pace that would take hours. Fetches only taxa it hasn't
// fetched before
import { existsSync } from 'node:fs'
import { SITELINKS_PATH, WIKIDATA_TAXA_PATH } from '../pipeline/files/paths.ts'
import { appendTsv, readTsv } from '../pipeline/files/tsv.ts'
import { chunk } from '../pipeline/sources/chunk.ts'
import {
  MAX_VALUES_PER_QUERY,
  querySparql,
} from '../pipeline/sources/sparql.ts'

const fetched = new Set(
  existsSync(SITELINKS_PATH)
    ? readTsv(SITELINKS_PATH).map(([item]) => item!)
    : [],
)
const pending = [
  ...new Set(readTsv(WIKIDATA_TAXA_PATH).map(([item]) => item!)).difference(
    fetched,
  ),
]
console.log(`Fetching sitelinks for ${pending.length} taxa`)

for (const [index, batch] of chunk(pending, MAX_VALUES_PER_QUERY).entries()) {
  const start = index * MAX_VALUES_PER_QUERY
  console.log(`Taxa ${start + 1} to ${start + batch.length}`)
  const rows = await querySparql(`
    SELECT ?item ?sitelinks WHERE {
      VALUES ?item { ${batch.map(item => `wd:${item}`).join(` `)} }
      ?item wikibase:sitelinks ?sitelinks .
    }`)
  appendTsv(SITELINKS_PATH, [`item`, `sitelinks`], rows)
}
console.log(`Done`)
