// Fetches how many Wikimedia sites have a page on each Wikidata taxon, into
// data/raw/sitelinks.tsv, as a measure of how well known the taxon is.
// Wikipedia's pageviews would be closer, but its API limits clients without an
// account to a pace that would take hours. Fetches only taxa it hasn't
// fetched before
import {
  appendSitelinks,
  readSitelinks,
  readWikidataTaxa,
} from '../pipeline/files/data-files.ts'
import { forEachQueryBatch } from '../pipeline/sources/sparql.ts'
import { fetchSitelinks } from '../pipeline/sources/wikidata.ts'

const fetched = new Set(readSitelinks().keys())
const pending = [
  ...new Set(readWikidataTaxa().map(({ item }) => item)).difference(fetched),
]
console.log(`Fetching sitelinks for ${pending.length} taxa`)
await forEachQueryBatch(pending, `Taxa`, async batch => {
  appendSitelinks(await fetchSitelinks(batch))
})
console.log(`Done`)
