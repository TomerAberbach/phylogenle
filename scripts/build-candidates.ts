// Joins the Dated tree, the Wikidata taxa, their sitelinks, and the Suggested
// names into data/work/candidates.json, best known first
import { writeFileSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { readSuggestedNames } from '../pipeline/files/data-files.ts'
import {
  CANDIDATES_PATH,
  SITELINKS_PATH,
  WIKIDATA_NAMES_PATH,
  WIKIDATA_TAXA_PATH,
  WORK_DIRECTORY,
} from '../pipeline/files/paths.ts'
import { readTsv } from '../pipeline/files/tsv.ts'
import { buildCandidates } from '../pipeline/names/candidates.ts'
import { loadDatedTree } from '../pipeline/tree/load-tree.ts'

const { tree, intruders } = await loadDatedTree()
const candidates = buildCandidates({
  tree,
  intruders,
  commonNames: readTsv(WIKIDATA_NAMES_PATH).map(([item, , name]) => ({
    item: item!,
    name: name!,
  })),
  taxa: readTsv(WIKIDATA_TAXA_PATH).map(
    ([item, ott, label, taxonName, rank, article, photo]) => ({
      item: item!,
      ott: Number(ott),
      label: label!,
      taxonName: taxonName!,
      rank: rank!,
      article: article!,
      photo: photo!,
    }),
  ),
  sitelinks: new Map(
    readTsv(SITELINKS_PATH).map(([item, count]) => [item!, Number(count)]),
  ),
  suggestedNames: readSuggestedNames(),
})

await mkdir(WORK_DIRECTORY, { recursive: true })
writeFileSync(CANDIDATES_PATH, JSON.stringify(candidates))
console.log(`Saved ${candidates.length} candidates`)
