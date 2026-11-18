// Joins the dated tree, the Wikidata taxa, and the pageviews into
// data/work/candidates.json, most viewed first
import { readFileSync, writeFileSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { buildCandidates } from './candidates.ts'
import { parseDatedTree } from './dated-tree.ts'
import {
  CANDIDATES_PATH,
  DATED_TREE_PATH,
  PAGEVIEWS_PATH,
  WIKIDATA_NAMES_PATH,
  WIKIDATA_TAXA_PATH,
  WORK_DIRECTORY,
} from './paths.ts'
import { readTsv } from './tsv.ts'

const candidates = buildCandidates({
  tree: parseDatedTree(readFileSync(DATED_TREE_PATH, `utf8`)),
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
  pageviews: new Map(
    readTsv(PAGEVIEWS_PATH).map(([article, views]) => [
      article!,
      Number(views),
    ]),
  ),
})

await mkdir(WORK_DIRECTORY, { recursive: true })
writeFileSync(CANDIDATES_PATH, JSON.stringify(candidates))
console.log(`Saved ${candidates.length} candidates`)
