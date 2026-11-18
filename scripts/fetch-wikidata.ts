// Fetches, into data/raw/, the English common names of Wikidata taxa with an
// Open Tree Taxonomy ID, and the label, scientific name, rank, English
// Wikipedia article, and image of each taxon that has a common name or is a
// named internal node of the dated tree. Internal nodes are fetched whether or
// not they have a common name, because Wikidata lacks one for many well-known
// clades, such as owls. Skips the fetch when both files exist
import { existsSync, readFileSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { parseDatedTree } from './dated-tree.ts'
import {
  DATED_TREE_PATH,
  RAW_DIRECTORY,
  WIKIDATA_NAMES_PATH,
  WIKIDATA_TAXA_PATH,
} from './paths.ts'
import { querySparql } from './sparql.ts'
import { writeTsv } from './tsv.ts'

// The service answers a query in at most 60 s, which a query for every taxon's
// details exceeds, so they're fetched this many taxa at a time
const BATCH_SIZE = 5000

if (existsSync(WIKIDATA_NAMES_PATH) && existsSync(WIKIDATA_TAXA_PATH)) {
  console.log(`Wikidata files exist. Delete them to fetch again`)
  process.exit(0)
}
await mkdir(RAW_DIRECTORY, { recursive: true })

console.log(`Fetching common names`)
const names = await querySparql(`
  SELECT ?item ?ott ?name WHERE {
    ?item wdt:P9157 ?ott ;
      wdt:P1843 ?name .
    FILTER(LANG(?name) = "en")
  }`)
console.log(`${names.length} names`)

const tree = parseDatedTree(readFileSync(DATED_TREE_PATH, `utf8`))
const otts = new Set(names.map(row => row[1]!))
for (let node = 1; node < tree.parents.length; node++) {
  const parent = tree.parents[node]!
  if (tree.otts[parent]) {
    otts.add(String(tree.otts[parent]))
  }
}
const ottList = [...otts]

const taxa: string[][] = []
for (let start = 0; start < ottList.length; start += BATCH_SIZE) {
  const batch = ottList.slice(start, start + BATCH_SIZE)
  console.log(
    `Fetching details for taxa ${start + 1} to ${start + batch.length} of ${ottList.length}`,
  )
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
  taxa.push(...rows)
}

// A rank can be a blank node, which has no item ID
const rankItems = [...new Set(taxa.map(row => row[4]!))].filter(rank =>
  /^Q\d+$/u.test(rank),
)
const rankLabels = new Map(
  (await querySparql(`
    SELECT ?rank ?label WHERE {
      VALUES ?rank { ${rankItems.map(rank => `wd:${rank}`).join(` `)} }
      ?rank rdfs:label ?label .
      FILTER(LANG(?label) = "en")
    }`)) as [string, string][],
)

writeTsv(WIKIDATA_NAMES_PATH, [`item`, `ott`, `name`], names)
writeTsv(
  WIKIDATA_TAXA_PATH,
  [`item`, `ott`, `label`, `taxonName`, `rank`, `article`, `image`],
  taxa.map(([item, ott, label, taxonName, rank, article, image]) => [
    item!,
    ott!,
    label!,
    taxonName!,
    rankLabels.get(rank!) ?? ``,
    article!,
    image!,
  ]),
)
console.log(`Saved ${names.length} names and ${taxa.length} taxon rows`)
