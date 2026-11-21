// Fetches, into data/raw/, the English common names of Wikidata taxa with an
// Open Tree Taxonomy ID, and the label, scientific name, rank, English
// Wikipedia article, and photo of each taxon that has a common name or is a
// named internal node of the Dated tree. Internal nodes are fetched whether or
// not they have a common name, because Wikidata lacks one for many well-known
// clades, such as owls. Then fetches the items writeLinks links to nodes that
// no item has the OTT of. Fetches only the taxa it hasn't fetched before.
// Delete the files to fetch again. After the tree or its patches
// change, pass --relink to find the tips with an article and link again
import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { markParents } from '../app/game/tree.ts'
import { readIgnoredCommonNames } from '../pipeline/files/data-files.ts'
import {
  RAW_DIRECTORY,
  SYNONYMS_PATH,
  TAXONOMY_PATH,
  WIKIDATA_ARTICLE_OTTS_PATH,
  WIKIDATA_FETCHED_OTTS_PATH,
  WIKIDATA_LINKS_PATH,
  WIKIDATA_NAMES_PATH,
  WIKIDATA_TAXA_PATH,
} from '../pipeline/files/paths.ts'
import { appendTsv, readTsv, writeTsv } from '../pipeline/files/tsv.ts'
import {
  keepLinksWithTaxonNames,
  parseSourceIds,
  resolveLinks,
  SOURCE_PROPERTIES,
} from '../pipeline/names/wikidata-links.ts'
import type { Link } from '../pipeline/names/wikidata-links.ts'
import { chunk } from '../pipeline/sources/chunk.ts'
import {
  MAX_VALUES_PER_QUERY,
  querySparql,
} from '../pipeline/sources/sparql.ts'
import type { DatedTree } from '../pipeline/tree/dated-tree.ts'
import { loadDatedTree } from '../pipeline/tree/load-tree.ts'
import { matchSameNodeTaxa } from '../pipeline/tree/place-taxa.ts'
import { forEachSynonym, forEachTaxon } from '../pipeline/tree/taxonomy.ts'

const main = async (): Promise<void> => {
  await mkdir(RAW_DIRECTORY, { recursive: true })
  await fetchCommonNames()
  const { tree } = await loadDatedTree()
  const hasChildren = markParents(tree)
  // The tips and the nodes to link depend on the tree, so linking again finds
  // them again
  const isRelinking = process.argv.includes(`--relink`)
  const rankLabels = new Map<string, string>()
  await fetchNewDetails(
    await listOttsToFetch(tree, hasChildren, isRelinking),
    rankLabels,
  )
  const fetchedTaxa = await relink(tree, hasChildren, isRelinking)
  await fetchLinkedItems(fetchedTaxa, rankLabels)
  console.log(`Done`)
}

const fetchCommonNames = async (): Promise<void> => {
  if (existsSync(WIKIDATA_NAMES_PATH)) {
    return
  }
  console.log(`Fetching common names`)
  const names = await querySparql(`
    SELECT ?item ?ott ?name WHERE {
      ?item wdt:P9157 ?ott ;
        wdt:P1843 ?name .
      FILTER(LANG(?name) = "en")
    }`)
  writeTsv(WIKIDATA_NAMES_PATH, [`item`, `ott`, `name`], names)
}

/**
 * The OTTs whose details haven't been fetched, among the taxa with a common
 * name, the named internal nodes, and the tips with an English Wikipedia
 * article
 */
const listOttsToFetch = async (
  tree: DatedTree,
  hasChildren: Uint8Array,
  isRelinking: boolean,
): Promise<string[]> => {
  const otts = new Set(readTsv(WIKIDATA_NAMES_PATH).map(row => row[1]!))
  for (const [node, ott] of tree.otts.entries()) {
    if (ott && hasChildren[node]) {
      otts.add(String(ott))
    }
  }

  // Tips whose items have an English Wikipedia article, such as the cheetah's,
  // though Wikidata gives them no English common name
  if (isRelinking || !existsSync(WIKIDATA_ARTICLE_OTTS_PATH)) {
    console.log(`Finding tips with an English Wikipedia article`)
    const tips = tree.otts
      .filter(
        (ott, node) => ott && !hasChildren[node] && !otts.has(String(ott)),
      )
      .values()
      .map(String)
      .toArray()
    const items = await queryStatements(
      `P9157`,
      { values: tips },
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
  return [...otts.difference(fetched)]
}

const fetchNewDetails = async (
  pending: string[],
  rankLabels: Map<string, string>,
): Promise<void> => {
  console.log(`Fetching details for ${pending.length} taxa`)
  for (const [index, batch] of chunk(pending, MAX_VALUES_PER_QUERY).entries()) {
    const start = index * MAX_VALUES_PER_QUERY
    console.log(`Taxa ${start + 1} to ${start + batch.length}`)
    await fetchDetails(
      `
    VALUES ?ott { ${batch.map(ott => `"${ott}"`).join(` `)} }
    ?item wdt:P9157 ?ott .`,
      rankLabels,
    )
    appendFileSync(WIKIDATA_FETCHED_OTTS_PATH, `${batch.join(`\n`)}\n`)
  }
}

/**
 * Links items to the nodes that no fetched item has the OTT of, when relinking
 * or when no links exist, and returns the rows of the fetched taxa. Relinking
 * first forgets the rows fetched for the previous links
 */
const relink = async (
  tree: DatedTree,
  hasChildren: Uint8Array,
  isRelinking: boolean,
): Promise<string[][]> => {
  if (isRelinking && existsSync(WIKIDATA_LINKS_PATH)) {
    forgetLinks()
  }
  const fetchedTaxa = readTsv(WIKIDATA_TAXA_PATH)
  if (isRelinking || !existsSync(WIKIDATA_LINKS_PATH)) {
    await writeLinks(tree, hasChildren, fetchedTaxa)
  }
  return fetchedTaxa
}

/**
 * Fetches the names and details of the linked items that lack rows for their
 * linked OTT. An item can have rows for its own OTT before it's linked to
 * another node
 */
const fetchLinkedItems = async (
  fetchedTaxa: string[][],
  rankLabels: Map<string, string>,
): Promise<void> => {
  const fetchedPairs = new Set(
    fetchedTaxa.map(([item, ott]) => `${item} ${ott}`),
  )
  const pendingLinks = readTsv(WIKIDATA_LINKS_PATH).filter(
    ([item, ott]) => !fetchedPairs.has(`${item} ${ott}`),
  )
  console.log(`Fetching ${pendingLinks.length} linked items`)
  for (const batch of chunk(pendingLinks, MAX_VALUES_PER_QUERY)) {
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
    await fetchDetails(values, rankLabels)
  }
}

/**
 * Queries the statements of a property whose items or values are among the
 * given ones, in batches, and returns each item with its value
 */
const queryStatements = async (
  property: string,
  bound: { items: string[] } | { values: string[] },
  filter = ``,
): Promise<[item: string, value: string][]> => {
  const [variable, terms] =
    `items` in bound
      ? [`item`, bound.items.map(item => `wd:${item}`)]
      : [`value`, bound.values.map(value => `"${value}"`)]
  const statements: [string, string][] = []
  for (const [index, batch] of chunk(terms, MAX_VALUES_PER_QUERY).entries()) {
    const start = index * MAX_VALUES_PER_QUERY
    console.log(
      `${property} ${variable}s ${start + 1} to ${start + batch.length}`,
    )
    const rows = await querySparql(`
      SELECT ?item ?value WHERE {
        VALUES ?${variable} { ${batch.join(` `)} }
        ?item wdt:${property} ?value .
        ${filter}
      }`)
    statements.push(
      ...rows.map(([item, value]) => [item!, value!] as [string, string]),
    )
  }
  return statements
}

/**
 * Adds the English labels of the ranks that `rankLabels` lacks, and an empty
 * label for a rank without one, so each rank is queried once
 */
const labelRanks = async (
  ranks: string[],
  rankLabels: Map<string, string>,
): Promise<void> => {
  // A rank can be a blank node, which has no item ID
  const items = [...new Set(ranks)].filter(
    rank => /^Q\d+$/u.test(rank) && !rankLabels.has(rank),
  )
  if (items.length === 0) {
    return
  }
  const rows = await querySparql(`
    SELECT ?rank ?label WHERE {
      VALUES ?rank { ${items.map(rank => `wd:${rank}`).join(` `)} }
      ?rank rdfs:label ?label .
      FILTER(LANG(?label) = "en")
    }`)
  for (const item of items) {
    rankLabels.set(item, ``)
  }
  for (const [rank, label] of rows) {
    rankLabels.set(rank!, label!)
  }
}

/**
 * Appends the details of the items that `values` binds to an OTT, a SPARQL
 * VALUES clause
 */
const fetchDetails = async (
  values: string,
  rankLabels: Map<string, string>,
): Promise<void> => {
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
  await labelRanks(
    rows.map(row => row[4]!),
    rankLabels,
  )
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

/**
 * Links items to the tree's nodes that no fetched item has the OTT of: items
 * with another taxonomy's ID, using NCBI's alone for tips, since tips are
 * many, items whose taxon is all of a node the tree names otherwise, and items
 * for a common name of either
 */
const writeLinks = async (
  tree: DatedTree,
  hasChildren: Uint8Array,
  fetchedTaxa: string[][],
): Promise<void> => {
  const linkedOtts = new Set(fetchedTaxa.map(([, ott]) => Number(ott)))
  const unlinked = new Set(tree.otts.filter(ott => ott && !linkedOtts.has(ott)))
  const internal = new Set(
    tree.otts.filter((ott, node) => ott && hasChildren[node]),
  )
  const sourceIds = new Map<string, number[]>()
  // The names of the taxa in `sourceIds`, lowercased
  const taxonNames = new Map<number, Set<string>>()
  const otts: number[] = []
  const parents: number[] = []
  await forEachTaxon(TAXONOMY_PATH, ({ ott, parent, name, sourceinfo }) => {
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
        taxonNames.set(ott, new Set([name.toLowerCase()]))
      }
    }
  })
  console.log(`Linking items to ${unlinked.size} nodes`)
  const idLinks = await matchSourceIds(sourceIds, taxonNames)

  const sameNodeOtts = matchSameNodeTaxa(tree, {
    otts: Int32Array.from(otts),
    parents: Int32Array.from(parents),
  })
  console.log(`Linking items of ${sameNodeOtts.size} taxa to their nodes`)
  const sameNodeLinks = (
    await queryStatements(`P9157`, {
      values: sameNodeOtts.keys().map(String).toArray(),
    })
  ).map(([item, ott]) => ({ item, ott: sameNodeOtts.get(Number(ott))! }))

  const ottsByItem = resolveLinks([...idLinks, ...sameNodeLinks])
  const commonNameLinks = resolveLinks(
    await matchCommonNames(ottsByItem, sameNodeOtts),
  )
  const via = new Map([
    ...idLinks.map(({ item }) => [item, `id`] as const),
    ...sameNodeLinks.map(({ item }) => [item, `same node`] as const),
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

/**
 * Items that have no OTT of their own and match one of the OTTs through
 * another taxonomy's ID. `sourceIds` lists the OTTs with each ID, such as
 * `ncbi:8570`, and `taxonNames` holds those taxa's lowercased names, which
 * gain their synonyms here
 */
const matchSourceIds = async (
  sourceIds: ReadonlyMap<string, number[]>,
  taxonNames: Map<number, Set<string>>,
): Promise<Link[]> => {
  const links: Link[] = []
  for (const [source, property] of Object.entries(SOURCE_PROPERTIES)) {
    const ids = sourceIds
      .keys()
      .filter(sourceId => sourceId.startsWith(`${source}:`))
      .map(sourceId => sourceId.slice(source.length + 1))
      .filter(id => /^\d+$/u.test(id))
      .toArray()
    const items = await queryStatements(
      property,
      { values: ids },
      `FILTER NOT EXISTS { ?item wdt:P9157 [] }`,
    )
    for (const [item, id] of items) {
      for (const ott of sourceIds.get(`${source}:${id}`) ?? []) {
        links.push({ item, ott })
      }
    }
  }

  const itemNames = Map.groupBy(
    await queryStatements(`P225`, {
      items: [...new Set(links.map(({ item }) => item))],
    }),
    ([item]) => item,
  )
  await forEachSynonym(SYNONYMS_PATH, ({ ott, name }) => {
    taxonNames.get(ott)?.add(name.toLowerCase())
  })
  return keepLinksWithTaxonNames(
    links,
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

/**
 * Items for a common name, such as "snake", each matched to the node of the
 * taxon it names, such as Serpentes. `ottsByItem` gives the nodes' OTTs of
 * taxa linked without an OTT of their own, and `sameNodeOtts` the node's OTT
 * of a taxon the tree has no node for. Skips the statements listed in
 * data/ignored-common-names.json
 */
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
  const links: Link[] = []
  for (const [item, taxon, ott] of rows) {
    if (ignored.has(`${item} ${taxon}`)) {
      continue
    }
    const linked = ott
      ? (sameNodeOtts.get(Number(ott)) ?? Number(ott))
      : ottsByItem.get(taxon!)
    if (linked) {
      links.push({ item: item!, ott: linked })
    }
  }
  return links
}

/**
 * Removes the rows fetched for the previous links, so their nodes count as
 * unlinked again
 */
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

await main()
