// Joins the Dated tree, the Wikidata taxa, their sitelinks, and the Suggested
// names into data/work/candidates.json, best known first
import { mkdir } from 'node:fs/promises'
import {
  readSitelinks,
  readSuggestedNames,
  readWikidataCommonNames,
  readWikidataTaxa,
  writeCandidates,
} from '../pipeline/files/data-files.ts'
import { WORK_DIRECTORY } from '../pipeline/files/paths.ts'
import { loadDatedTree } from '../pipeline/load-tree.ts'
import { buildCandidates } from '../pipeline/names/candidates.ts'

const tree = await loadDatedTree()
const candidates = buildCandidates({
  tree,
  commonNames: readWikidataCommonNames(),
  taxa: readWikidataTaxa(),
  sitelinks: readSitelinks(),
  suggestedNames: readSuggestedNames(),
})

await mkdir(WORK_DIRECTORY, { recursive: true })
writeCandidates(candidates)
console.log(`Saved ${candidates.length} candidates`)
