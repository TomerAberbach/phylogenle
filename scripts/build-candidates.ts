// Joins the dated tree, the Wikidata taxa, their sitelinks, and the suggested
// names into data/work/candidates.json, best known first
import { writeFileSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { buildCandidates } from './candidates.ts'
import { readSuggestedNames } from './data-files.ts'
import { loadDatedTree } from './load-tree.ts'
import {
  CANDIDATES_PATH,
  SITELINKS_PATH,
  WIKIDATA_NAMES_PATH,
  WIKIDATA_TAXA_PATH,
  WORK_DIRECTORY,
} from './paths.ts'
import { readTsv } from './tsv.ts'

const { tree, intruders } = await loadDatedTree()
const candidates = buildCandidates({
  tree,
  intruders,
  commonNames: readTsv(WIKIDATA_NAMES_PATH).map(([item, , name]) => ({
    item: item!,
    name: name!,
  })),
  taxa: readTsv(WIKIDATA_TAXA_PATH).map(
    ([item, ott, label, taxonName, rank, article, image]) => ({
      item: item!,
      ott: Number(ott),
      label: label!,
      taxonName: taxonName!,
      rank: rank!,
      article: article!,
      image: image!,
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
