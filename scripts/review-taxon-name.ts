// Saves a Reviewed taxon name to data/reviewed-taxon-names.json.enc:
// `<ott> <name> <rank> <reason> [article]`, with an empty rank when it has none.
// `<ott> remove` deletes one. Without arguments, prints them all
import {
  readReviewedTaxonNames,
  writeReviewedTaxonNames,
} from '../pipeline/files/data-files.ts'

const [ottText, taxonName, rank, reason, article] = process.argv.slice(2)
const reviewed = readReviewedTaxonNames()
const ott = Number(ottText)
const previous = reviewed.find(name => name.ott === ott)
const others = reviewed.filter(name => name !== previous)

if (ottText === undefined) {
  console.log(JSON.stringify(reviewed, null, 1))
} else if (taxonName === `remove`) {
  if (!previous) {
    throw new Error(`OTT ${ottText} has no Reviewed taxon name`)
  }
  writeReviewedTaxonNames(others)
  console.log(`Removed`, previous)
} else if (
  Number.isSafeInteger(ott) &&
  ott > 0 &&
  taxonName &&
  rank !== undefined &&
  // Wikidata's ranks are lowercase words, so this catches a forgotten rank
  /^[a-z]*$/u.test(rank) &&
  reason
) {
  const saved = { ott, taxonName, rank, ...(article && { article }), reason }
  writeReviewedTaxonNames([...others, saved])
  // The encrypted file's diff can't show what changed
  if (previous) {
    console.log(`Replaced`, previous)
  }
  console.log(`Saved`, saved)
} else {
  throw new Error(
    `Pass an OTT, name, lowercase rank, reason, and optionally an article, or an OTT and remove`,
  )
}
