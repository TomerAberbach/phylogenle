// Fetches, into data/raw/, the English common names of Wikidata taxa with an
// Open Tree Taxonomy ID, and the label, scientific name, rank, English
// Wikipedia article, and image of each taxon that has a common name or is a
// named internal node of the dated tree. Internal nodes are fetched whether or
// not they have a common name, because Wikidata lacks one for many well-known
// clades, such as owls. Fetches only the taxa it hasn't fetched before, so a
// rerun after the tree changes is quick. Delete the files to fetch again
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { loadDatedTree } from './load-tree.ts'
import {
  RAW_DIRECTORY,
  WIKIDATA_FETCHED_OTTS_PATH,
  WIKIDATA_NAMES_PATH,
  WIKIDATA_TAXA_PATH,
} from './paths.ts'
import { querySparql } from './sparql.ts'
import { readTsv, writeTsv } from './tsv.ts'

// The service answers a query in at most 60 s, which a query for every taxon's
// details exceeds, so they're fetched this many taxa at a time
const BATCH_SIZE = 5000

await mkdir(RAW_DIRECTORY, { recursive: true })

if (!existsSync(WIKIDATA_NAMES_PATH)) {
  console.log(`Fetching common names`)
  const names = await querySparql(`
    SELECT ?item ?ott ?name WHERE {
      ?item wdt:P9157 ?ott ;
        wdt:P1843 ?name .
      FILTER(LANG(?name) = "en")
    }`)
  writeTsv(WIKIDATA_NAMES_PATH, [`item`, `ott`, `name`], names)
}

const { tree } = await loadDatedTree()
const otts = new Set(readTsv(WIKIDATA_NAMES_PATH).map(row => row[1]!))
for (let node = 1; node < tree.parents.length; node++) {
  const parent = tree.parents[node]!
  if (tree.otts[parent]) {
    otts.add(String(tree.otts[parent]))
  }
}

if (!existsSync(WIKIDATA_TAXA_PATH)) {
  writeTsv(
    WIKIDATA_TAXA_PATH,
    [`item`, `ott`, `label`, `taxonName`, `rank`, `article`, `image`],
    [],
  )
}
const fetched = new Set(
  existsSync(WIKIDATA_FETCHED_OTTS_PATH)
    ? readFileSync(WIKIDATA_FETCHED_OTTS_PATH, `utf8`).split(`\n`)
    : [],
)
const pending = [...otts.difference(fetched)]
console.log(`Fetching details for ${pending.length} taxa`)

const fetchRankLabels = async (
  ranks: string[],
): Promise<Map<string, string>> => {
  // A rank can be a blank node, which has no item ID
  const items = [...new Set(ranks)].filter(rank => /^Q\d+$/u.test(rank))
  if (items.length === 0) {
    return new Map()
  }
  return new Map(
    (await querySparql(`
      SELECT ?rank ?label WHERE {
        VALUES ?rank { ${items.map(rank => `wd:${rank}`).join(` `)} }
        ?rank rdfs:label ?label .
        FILTER(LANG(?label) = "en")
      }`)) as [string, string][],
  )
}

for (let start = 0; start < pending.length; start += BATCH_SIZE) {
  const batch = pending.slice(start, start + BATCH_SIZE)
  console.log(`Taxa ${start + 1} to ${start + batch.length}`)
  const rows = await querySparql(`
    SELECT ?item ?ott ?label ?taxonName ?rank ?article ?image WHERE {
      VALUES ?ott { ${batch.map(ott => `"${ott}"`).join(` `)} }
      ?item wdt:P9157 ?ott .
      OPTIONAL { ?item rdfs:label ?label . FILTER(LANG(?label) = "en") }
      OPTIONAL { ?item wdt:P225 ?taxonName }
      OPTIONAL { ?item wdt:P105 ?rank }
      OPTIONAL {
        ?article schema:about ?item ;
          schema:isPartOf <https://en.wikipedia.org/> .
      }
      OPTIONAL { ?item wdt:P18 ?image }
    }`)
  const rankLabels = await fetchRankLabels(rows.map(row => row[4]!))
  appendFileSync(
    WIKIDATA_TAXA_PATH,
    rows
      .map(([item, ott, label, taxonName, rank, article, image]) =>
        [
          item!,
          ott!,
          label!,
          taxonName!,
          rankLabels.get(rank!) ?? ``,
          article!,
          image!,
        ]
          .map(value => value.replaceAll(/[\t\r\n]/gu, ` `))
          .join(`\t`),
      )
      .map(line => `${line}\n`)
      .join(``),
  )
  appendFileSync(WIKIDATA_FETCHED_OTTS_PATH, `${batch.join(`\n`)}\n`)
}
console.log(`Done`)
