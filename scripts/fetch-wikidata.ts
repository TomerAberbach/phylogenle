// Fetches, into data/raw/, the English common names of Wikidata taxa with an
// Open Tree Taxonomy ID, and the label, scientific name, rank, English
// Wikipedia article, and image of each taxon that has a common name or is a
// named internal node of the dated tree. Internal nodes are fetched whether or
// not they have a common name, because Wikidata lacks one for many well-known
// clades, such as owls. Then links nodes that no item has the OTT of to items
// through other taxonomies' IDs, such as NCBI's, through taxa that are all of
// a node, such as a genus with one species, and through items for a common
// name, such as "snake", and fetches those items too. Fetches only
// the taxa it hasn't fetched before, so a rerun after the tree changes is
// quick. Delete the files to fetch again. After the tree or its patches
// change, pass --relink to find the tips with an article and link again
import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { findParents } from '../app/tree.ts'
import { readIgnoredCommonNames } from './data-files.ts'
import type { DatedTree } from './dated-tree.ts'
import { loadDatedTree } from './load-tree.ts'
import {
  RAW_DIRECTORY,
  SYNONYMS_PATH,
  TAXONOMY_PATH,
  WIKIDATA_ARTICLE_OTTS_PATH,
  WIKIDATA_FETCHED_OTTS_PATH,
  WIKIDATA_LINKS_PATH,
  WIKIDATA_NAMES_PATH,
  WIKIDATA_TAXA_PATH,
} from './paths.ts'
import { matchSameNodeTaxa } from './place-taxa.ts'
import { querySparql } from './sparql.ts'
import { forEachSynonym, forEachTaxon } from './taxonomy.ts'
import { appendTsv, readTsv, writeTsv } from './tsv.ts'
import {
  keepMatchesWithTaxonNames,
  parseSourceIds,
  resolveLinks,
  SOURCE_PROPERTIES,
} from './wikidata-links.ts'
import type { Link } from './wikidata-links.ts'

// The service answers a query in at most 60 s, which a query for every taxon's
// details exceeds, so they're fetched this many taxa at a time
const BATCH_SIZE = 5000

await mkdir(RAW_DIRECTORY, { recursive: true })

// Queries the items with each value of a property, in batches, and returns
// each item with its value
const queryItemsByValue = async (
  property: string,
  values: string[],
  filter = ``,
): Promise<[item: string, value: string][]> => {
  const items: [string, string][] = []
  for (let start = 0; start < values.length; start += BATCH_SIZE) {
    console.log(`${property} values ${start + 1} to ${start + BATCH_SIZE}`)
    const rows = await querySparql(`
      SELECT ?item ?value WHERE {
        VALUES ?value { ${values
          .slice(start, start + BATCH_SIZE)
          .map(value => `"${value}"`)
          .join(` `)} }
        ?item wdt:${property} ?value .
        ${filter}
      }`)
    items.push(
      ...rows.map(([item, value]) => [item!, value!] as [string, string]),
    )
  }
  return items
}

// Queries each item's values of a property, in batches
const queryValuesOfItems = async (
  property: string,
  items: string[],
): Promise<[item: string, value: string][]> => {
  const values: [string, string][] = []
  for (let start = 0; start < items.length; start += BATCH_SIZE) {
    const rows = await querySparql(`
      SELECT ?item ?value WHERE {
        VALUES ?item { ${items
          .slice(start, start + BATCH_SIZE)
          .map(item => `wd:${item}`)
          .join(` `)} }
        ?item wdt:${property} ?value .
      }`)
    values.push(
      ...rows.map(([item, value]) => [item!, value!] as [string, string]),
    )
  }
  return values
}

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
const hasChildren = findParents(tree)
for (const [node, ott] of tree.otts.entries()) {
  if (ott && hasChildren[node]) {
    otts.add(String(ott))
  }
}

// Tips whose items have an English Wikipedia article, such as the cheetah's,
// though Wikidata gives them no English common name
// The tips and the nodes to link depend on the tree, so linking again finds
// them again
const isRelinking = process.argv.includes(`--relink`)

if (isRelinking || !existsSync(WIKIDATA_ARTICLE_OTTS_PATH)) {
  console.log(`Finding tips with an English Wikipedia article`)
  const tips = tree.otts
    .filter((ott, node) => ott && !hasChildren[node] && !otts.has(String(ott)))
    .values()
    .map(String)
    .toArray()
  const items = await queryItemsByValue(
    `P9157`,
    tips,
    `?article schema:about ?item ;
      schema:isPartOf <https://en.wikipedia.org/> .`,
  )
  writeFileSync(
    WIKIDATA_ARTICLE_OTTS_PATH,
    [...new Set(items.map(([, ott]) => ott))].join(`\n`),
  )
}
for (const ott of readFileSync(WIKIDATA_ARTICLE_OTTS_PATH, `utf8`).split(
  `\n`,
)) {
  otts.add(ott)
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

// Appends the details of the items that `values` binds to an OTT, a SPARQL
// VALUES clause
const fetchDetails = async (values: string): Promise<void> => {
  const rows = await querySparql(`
    SELECT ?item ?ott ?label ?taxonName ?rank ?article ?image WHERE {
      ${values}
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
  appendTsv(
    WIKIDATA_TAXA_PATH,
    [`item`, `ott`, `label`, `taxonName`, `rank`, `article`, `image`],
    rows.map(([item, ott, label, taxonName, rank, article, image]) => [
      item!,
      ott!,
      label!,
      taxonName!,
      rankLabels.get(rank!) ?? ``,
      article!,
      image!,
    ]),
  )
}

for (let start = 0; start < pending.length; start += BATCH_SIZE) {
  const batch = pending.slice(start, start + BATCH_SIZE)
  console.log(`Taxa ${start + 1} to ${start + batch.length}`)
  await fetchDetails(`
    VALUES ?ott { ${batch.map(ott => `"${ott}"`).join(` `)} }
    ?item wdt:P9157 ?ott .`)
  appendFileSync(WIKIDATA_FETCHED_OTTS_PATH, `${batch.join(`\n`)}\n`)
}

// Items that have no OTT of their own and match one of the OTTs through
// another taxonomy's ID. `sourceIds` lists the OTTs with each ID, such as
// `ncbi:8570`
const matchSourceIds = async (
  sourceIds: ReadonlyMap<string, number[]>,
): Promise<Link[]> => {
  const matches: Link[] = []
  for (const [source, property] of Object.entries(SOURCE_PROPERTIES)) {
    const ids = sourceIds
      .keys()
      .filter(sourceId => sourceId.startsWith(`${source}:`))
      .map(sourceId => sourceId.slice(source.length + 1))
      .filter(id => /^\d+$/u.test(id))
      .toArray()
    const items = await queryItemsByValue(
      property,
      ids,
      `FILTER NOT EXISTS { ?item wdt:P9157 [] }`,
    )
    for (const [item, id] of items) {
      for (const ott of sourceIds.get(`${source}:${id}`) ?? []) {
        matches.push({ item, ott })
      }
    }
  }

  const itemNames = Map.groupBy(
    await queryValuesOfItems(`P225`, [
      ...new Set(matches.map(({ item }) => item)),
    ]),
    ([item]) => item,
  )
  const matchedOtts = new Set(matches.map(({ ott }) => ott))
  const taxonNames = new Map<number, Set<string>>()
  const addName = ({ ott, name }: { ott: number; name: string }) => {
    if (matchedOtts.has(ott)) {
      taxonNames.set(
        ott,
        (taxonNames.get(ott) ?? new Set()).add(name.toLowerCase()),
      )
    }
  }
  await forEachTaxon(TAXONOMY_PATH, addName)
  await forEachSynonym(SYNONYMS_PATH, addName)
  return keepMatchesWithTaxonNames(
    matches,
    new Map(
      itemNames
        .entries()
        .map(([item, rows]) => [
          item,
          rows.map(([, name]) => name.toLowerCase()),
        ]),
    ),
    taxonNames,
  )
}

// Items for a common name, such as "snake", each matched to the node of the
// taxon it names, such as Serpentes. `ottsByItem` gives the nodes' OTTs of
// taxa linked without an OTT of their own, and `sameNodeOtts` the node's OTT
// of a taxon the tree has no node for. Skips the statements listed in
// data/ignored-common-names.json
const matchCommonNames = async (
  ottsByItem: ReadonlyMap<string, number>,
  sameNodeOtts: ReadonlyMap<number, number>,
): Promise<Link[]> => {
  const rows = await querySparql(`
    SELECT ?item ?taxon ?ott WHERE {
      { ?item wdt:P13176 ?taxon } UNION { ?taxon wdt:P14067 ?item }
      OPTIONAL { ?taxon wdt:P9157 ?ott }
      FILTER NOT EXISTS { ?item wdt:P9157 [] }
    }`)
  const ignored = new Set(
    readIgnoredCommonNames().map(({ item, taxon }) => `${item} ${taxon}`),
  )
  const matches: Link[] = []
  for (const [item, taxon, ott] of rows) {
    if (ignored.has(`${item} ${taxon}`)) {
      continue
    }
    const linked = ott
      ? (sameNodeOtts.get(Number(ott)) ?? Number(ott))
      : ottsByItem.get(taxon!)
    if (linked) {
      matches.push({ item: item!, ott: linked })
    }
  }
  return matches
}

// Links items to the tree's nodes that no fetched item has the OTT of: items
// with another taxonomy's ID, using NCBI's alone for tips, since tips are
// many, items whose taxon is all of a node the tree names otherwise, and items
// for a common name of either
const writeLinks = async (tree: DatedTree): Promise<void> => {
  const linkedOtts = new Set(
    readTsv(WIKIDATA_TAXA_PATH).map(([, ott]) => Number(ott)),
  )
  const unlinked = new Set(tree.otts.filter(ott => ott && !linkedOtts.has(ott)))
  const internal = new Set(
    tree.otts.filter((ott, node) => ott && hasChildren[node]),
  )
  const sourceIds = new Map<string, number[]>()
  const otts: number[] = []
  const parents: number[] = []
  await forEachTaxon(TAXONOMY_PATH, ({ ott, parent, sourceinfo }) => {
    otts.push(ott)
    parents.push(parent)
    if (!unlinked.has(ott)) {
      return
    }
    for (const sourceId of parseSourceIds(sourceinfo)) {
      if (internal.has(ott) || sourceId.startsWith(`ncbi:`)) {
        const sourceOtts = sourceIds.get(sourceId) ?? []
        sourceOtts.push(ott)
        sourceIds.set(sourceId, sourceOtts)
      }
    }
  })
  console.log(`Linking items to ${unlinked.size} nodes`)
  const idMatches = await matchSourceIds(sourceIds)

  const sameNodeOtts = matchSameNodeTaxa(tree, {
    otts: Int32Array.from(otts),
    parents: Int32Array.from(parents),
  })
  console.log(`Linking items of ${sameNodeOtts.size} taxa to their nodes`)
  const sameNodeMatches = (
    await queryItemsByValue(`P9157`, sameNodeOtts.keys().map(String).toArray())
  ).map(([item, ott]) => ({ item, ott: sameNodeOtts.get(Number(ott))! }))

  const ottsByItem = resolveLinks([...idMatches, ...sameNodeMatches])
  const commonNameLinks = resolveLinks(
    await matchCommonNames(ottsByItem, sameNodeOtts),
  )
  const via = new Map([
    ...idMatches.map(({ item }) => [item, `id`] as const),
    ...sameNodeMatches.map(({ item }) => [item, `same node`] as const),
  ])
  writeTsv(
    WIKIDATA_LINKS_PATH,
    [`item`, `ott`, `via`],
    [
      ...ottsByItem
        .entries()
        .map(([item, ott]) => [item, String(ott), via.get(item)!]),
      ...commonNameLinks
        .entries()
        .filter(([item]) => !ottsByItem.has(item))
        .map(([item, ott]) => [item, String(ott), `common name`]),
    ],
  )
}

// Removes the rows fetched for the previous links, so their nodes count as
// unlinked again
const forgetLinks = (): void => {
  const linked = new Set(
    readTsv(WIKIDATA_LINKS_PATH).map(([item, ott]) => `${item} ${ott}`),
  )
  for (const path of [WIKIDATA_TAXA_PATH, WIKIDATA_NAMES_PATH]) {
    const [header, ...rows] = readFileSync(path, `utf8`).split(/(?<=\n)/u)
    writeFileSync(
      path,
      [
        header,
        ...rows.filter(row => !linked.has(row.split(`\t`, 2).join(` `))),
      ].join(``),
    )
  }
}

if (isRelinking && existsSync(WIKIDATA_LINKS_PATH)) {
  forgetLinks()
}
if (isRelinking || !existsSync(WIKIDATA_LINKS_PATH)) {
  await writeLinks(tree)
}
// An item can have rows for its own OTT before it's linked to another node
const fetchedPairs = new Set(
  readTsv(WIKIDATA_TAXA_PATH).map(([item, ott]) => `${item} ${ott}`),
)
const pendingLinks = readTsv(WIKIDATA_LINKS_PATH).filter(
  ([item, ott]) => !fetchedPairs.has(`${item} ${ott}`),
)
console.log(`Fetching ${pendingLinks.length} linked items`)
for (let start = 0; start < pendingLinks.length; start += BATCH_SIZE) {
  const batch = pendingLinks.slice(start, start + BATCH_SIZE)
  const values = `VALUES (?item ?ott) { ${batch
    .map(([item, ott]) => `(wd:${item} "${ott}")`)
    .join(` `)} }`
  const names = await querySparql(`
    SELECT ?item ?ott ?name WHERE {
      ${values}
      ?item wdt:P1843 ?name .
      FILTER(LANG(?name) = "en")
    }`)
  appendTsv(WIKIDATA_NAMES_PATH, [`item`, `ott`, `name`], names)
  await fetchDetails(values)
}
console.log(`Done`)
