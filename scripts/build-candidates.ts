// Joins the Dated tree, the Wikidata taxa, their sitelinks, and the Suggested
// names into data/work/candidates.json, best known first
import { writeFileSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import {
  readSitelinks,
  readSuggestedNames,
  readWikidataCommonNames,
  readWikidataTaxa,
} from '../pipeline/files/data-files.ts'
import { CANDIDATES_PATH, WORK_DIRECTORY } from '../pipeline/files/paths.ts'
import { loadDatedTree } from '../pipeline/load-tree.ts'
import { buildCandidates } from '../pipeline/names/candidates.ts'

const { tree, intruders } = await loadDatedTree()
const candidates = buildCandidates({
  tree,
  intruders,
  commonNames: readWikidataCommonNames(),
  taxa: readWikidataTaxa(),
  sitelinks: readSitelinks(),
  suggestedNames: readSuggestedNames(),
})

await mkdir(WORK_DIRECTORY, { recursive: true })
writeFileSync(CANDIDATES_PATH, JSON.stringify(candidates))
console.log(`Saved ${candidates.length} candidates`)
