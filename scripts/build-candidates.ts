// Joins the Dated tree, the Wikidata taxa, their sitelinks, and the Suggested
// names into data/work/candidates.json, best known first. Names each example by
// its accepted Display name, so build again after a review
import { mkdir } from 'node:fs/promises'
import {
  readIgnoredPhotos,
  readReviewedTaxonNames,
  readSitelinks,
  readSuggestedNames,
  readVerdicts,
  readWikidataCommonNames,
  readWikidataTaxa,
  writeCandidates,
} from '../pipeline/files/data-files.ts'
import { WORK_DIRECTORY } from '../pipeline/files/paths.ts'
import { loadDatedTree } from '../pipeline/load-tree.ts'
import { buildCandidates } from '../pipeline/names/candidates.ts'

const tree = await loadDatedTree()
const ignoredPhotos = readIgnoredPhotos()
const candidates = buildCandidates({
  tree,
  commonNames: readWikidataCommonNames(),
  taxa: readWikidataTaxa().map(taxon =>
    ignoredPhotos.has(taxon.photo) ? { ...taxon, photo: `` } : taxon,
  ),
  sitelinks: readSitelinks(),
  suggestedNames: readSuggestedNames(),
  reviewedTaxonNames: readReviewedTaxonNames(),
  displayNames: new Map(
    readVerdicts()
      .values()
      .filter(verdict => verdict.accept)
      .map(({ ott, displayName }) => [ott, displayName]),
  ),
})

await mkdir(WORK_DIRECTORY, { recursive: true })
writeCandidates(candidates)
console.log(`Saved ${candidates.length} candidates`)
