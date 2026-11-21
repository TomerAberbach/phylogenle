// Fetches, into data/raw/, the English common names of Wikidata taxa with an
// Open Tree Taxonomy ID, and the label, scientific name, rank, English
// Wikipedia article, and photo of each taxon that has a common name or is a
// named internal node of the Dated tree. Internal nodes are fetched whether or
// not they have a common name, because Wikidata lacks one for many well-known
// clades, such as owls. Then fetches the items findLinks links to nodes that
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
import { parseArgs } from 'node:util'
import { markParents } from '../app/game/tree.ts'
import {
  RAW_DIRECTORY,
  WIKIDATA_ARTICLE_OTTS_PATH,
  WIKIDATA_FETCHED_OTTS_PATH,
  WIKIDATA_LINKS_PATH,
  WIKIDATA_NAMES_PATH,
  WIKIDATA_TAXA_PATH,
} from '../pipeline/files/paths.ts'
import {
  appendTsv,
  readTsv,
  removeTsvRows,
  writeTsv,
} from '../pipeline/files/tsv.ts'
import { loadDatedTree } from '../pipeline/load-tree.ts'
import { FIRST_SUGGESTED_OTT } from '../pipeline/names/gaps.ts'
import { findLinks } from '../pipeline/names/link-items.ts'
import { chunk } from '../pipeline/sources/chunk.ts'
import { MAX_VALUES_PER_QUERY } from '../pipeline/sources/sparql.ts'
import {
  fetchAllCommonNames,
  fetchLinkedCommonNames,
  fetchTaxonDetails,
  findItemsWithArticles,
} from '../pipeline/sources/wikidata.ts'
import type { DatedTree } from '../pipeline/tree/dated-tree.ts'

const main = async (): Promise<void> => {
  await mkdir(RAW_DIRECTORY, { recursive: true })
  await fetchCommonNames()
  const tree = await loadDatedTree()
  const hasChildren = markParents(tree)
  // The tips and the nodes to link depend on the tree, so linking again finds
  // them again
  // Throws on an unknown flag
  const isRelinking = parseArgs({
    options: { relink: { type: `boolean`, default: false } },
  }).values.relink
  await fetchNewDetails(await listOttsToFetch(tree, hasChildren, isRelinking))
  const fetchedTaxa = await relink(tree, hasChildren, isRelinking)
  await fetchLinkedItems(fetchedTaxa)
  console.log(`Done`)
}

const fetchCommonNames = async (): Promise<void> => {
  if (existsSync(WIKIDATA_NAMES_PATH)) {
    return
  }
  console.log(`Fetching common names`)
  writeTsv(
    WIKIDATA_NAMES_PATH,
    [`item`, `ott`, `name`],
    await fetchAllCommonNames(),
  )
}

/**
 * The OTTs whose details haven't been fetched, among the taxa with a common
 * name, the named internal nodes but those of Suggested names, which have no
 * item, and the tips with an English Wikipedia article
 */
const listOttsToFetch = async (
  tree: DatedTree,
  hasChildren: Uint8Array,
  isRelinking: boolean,
): Promise<string[]> => {
  const otts = new Set(readTsv(WIKIDATA_NAMES_PATH).map(row => row[1]!))
  for (const [node, ott] of tree.otts.entries()) {
    if (ott && ott < FIRST_SUGGESTED_OTT && hasChildren[node]) {
      otts.add(String(ott))
    }
  }

  const tips = await readTipsWithArticles(tree, hasChildren, otts, isRelinking)
  for (const ott of tips) {
    otts.add(ott)
  }

  const fetched = new Set(
    existsSync(WIKIDATA_FETCHED_OTTS_PATH)
      ? readOtts(WIKIDATA_FETCHED_OTTS_PATH)
      : [],
  )
  return [...otts.difference(fetched)]
}

/**
 * The OTTs of tips whose items have an English Wikipedia article, such as the
 * cheetah's, though Wikidata gives them no English common name. Finds them
 * when relinking or the first time, leaving out the OTTs in `known`, and reads
 * the saved ones after
 */
const readTipsWithArticles = async (
  tree: DatedTree,
  hasChildren: Uint8Array,
  known: ReadonlySet<string>,
  isRelinking: boolean,
): Promise<string[]> => {
  if (isRelinking || !existsSync(WIKIDATA_ARTICLE_OTTS_PATH)) {
    console.log(`Finding tips with an English Wikipedia article`)
    const tips = tree.otts
      .filter(
        (ott, node) => ott && !hasChildren[node] && !known.has(String(ott)),
      )
      .values()
      .map(String)
      .toArray()
    const items = await findItemsWithArticles(tips)
    writeFileSync(
      WIKIDATA_ARTICLE_OTTS_PATH,
      [...new Set(items.map(([, ott]) => ott))].join(`\n`),
    )
  }
  return readOtts(WIKIDATA_ARTICLE_OTTS_PATH)
}

/** Reads a file of one OTT per line, skipping blank lines */
const readOtts = (path: string): string[] =>
  readFileSync(path, `utf8`)
    .split(`\n`)
    .filter(line => line !== ``)

const fetchNewDetails = async (pending: string[]): Promise<void> => {
  console.log(`Fetching details for ${pending.length} taxa`)
  for (const [index, batch] of chunk(pending, MAX_VALUES_PER_QUERY).entries()) {
    const start = index * MAX_VALUES_PER_QUERY
    console.log(`Taxa ${start + 1} to ${start + batch.length}`)
    appendTaxonDetails(await fetchTaxonDetails({ otts: batch }))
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
    writeTsv(
      WIKIDATA_LINKS_PATH,
      [`item`, `ott`, `via`],
      await findLinks(tree, hasChildren, fetchedTaxa),
    )
  }
  return fetchedTaxa
}

/**
 * Fetches the names and details of the linked items that lack rows for their
 * linked OTT. An item can have rows for its own OTT before it's linked to
 * another node
 */
const fetchLinkedItems = async (fetchedTaxa: string[][]): Promise<void> => {
  const fetchedPairs = new Set(
    fetchedTaxa.map(([item, ott]) => `${item} ${ott}`),
  )
  const pendingLinks = readTsv(WIKIDATA_LINKS_PATH).filter(
    ([item, ott]) => !fetchedPairs.has(`${item} ${ott}`),
  )
  console.log(`Fetching ${pendingLinks.length} linked items`)
  for (const batch of chunk(pendingLinks, MAX_VALUES_PER_QUERY)) {
    appendTsv(
      WIKIDATA_NAMES_PATH,
      [`item`, `ott`, `name`],
      await fetchLinkedCommonNames(batch),
    )
    appendTaxonDetails(await fetchTaxonDetails({ links: batch }))
  }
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
    removeTsvRows(path, ([item, ott]) => linked.has(`${item} ${ott}`))
  }
}

/** Adds rows of taxon details, in the columns `fetchTaxonDetails` returns */
const appendTaxonDetails = (rows: string[][]): void => {
  appendTsv(
    WIKIDATA_TAXA_PATH,
    [`item`, `ott`, `label`, `taxonName`, `rank`, `article`, `image`],
    rows,
  )
}

await main()
