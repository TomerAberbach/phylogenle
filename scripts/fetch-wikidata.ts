// Fetches, into data/raw/, the English common names of Wikidata taxa with an
// Open Tree Taxonomy ID, and the label, scientific name, rank, English
// Wikipedia article, and photo of each taxon that has a common name or is a
// named internal node of the Dated tree. Internal nodes are fetched whether or
// not they have a common name, because Wikidata lacks one for many well-known
// clades, such as owls. Then fetches the items findLinks links to nodes that
// no item has the OTT of. Fetches only the taxa it hasn't fetched before.
// Delete the files to fetch again. After the tree or its patches
// change, pass --relink to find the tips with an article and link again
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import {
  appendFetchedOtts,
  appendWikidataCommonNames,
  appendWikidataTaxa,
  readArticleOtts,
  readFetchedOtts,
  readWikidataCommonNames,
  readWikidataLinks,
  readWikidataTaxa,
  removeLinkedRows,
  writeArticleOtts,
  writeWikidataLinks,
} from '../pipeline/files/data-files.ts'
import { RAW_DIRECTORY, WIKIDATA_NAMES_PATH } from '../pipeline/files/paths.ts'
import { loadDatedTree } from '../pipeline/load-tree.ts'
import { FIRST_SUGGESTED_OTT } from '../pipeline/names/gaps.ts'
import { findLinks } from '../pipeline/names/link-items.ts'
import { forEachQueryBatch } from '../pipeline/sources/sparql.ts'
import {
  fetchAllCommonNames,
  fetchLinkedCommonNames,
  fetchTaxonDetails,
  findItemsWithArticles,
} from '../pipeline/sources/wikidata.ts'
import { markParents } from '../pipeline/tree/dated-tree.ts'
import type { DatedTree } from '../pipeline/tree/dated-tree.ts'

const main = async (): Promise<void> => {
  await mkdir(RAW_DIRECTORY, { recursive: true })
  // Throws on an unknown flag
  const isRelinking = parseArgs({
    options: { relink: { type: `boolean`, default: false } },
  }).values.relink
  await fetchCommonNames()
  const tree = await loadDatedTree()
  const hasChildren = markParents(tree)
  // The tips and the nodes to link depend on the tree, so linking again finds
  // them again
  await fetchNewDetails(await listOttsToFetch(tree, hasChildren, isRelinking))
  await relink(tree, hasChildren, isRelinking)
  await fetchLinkedItems()
  console.log(`Done`)
}

const fetchCommonNames = async (): Promise<void> => {
  if (existsSync(WIKIDATA_NAMES_PATH)) {
    return
  }
  console.log(`Fetching common names`)
  appendWikidataCommonNames(await fetchAllCommonNames())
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
): Promise<number[]> => {
  const otts = new Set(readWikidataCommonNames().map(({ ott }) => ott))
  for (const [node, ott] of tree.otts.entries()) {
    if (ott && ott < FIRST_SUGGESTED_OTT && hasChildren[node]) {
      otts.add(ott)
    }
  }
  for (const ott of await readTipsWithArticles(
    tree,
    hasChildren,
    otts,
    isRelinking,
  )) {
    otts.add(ott)
  }
  return [...otts.difference(readFetchedOtts())]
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
  known: ReadonlySet<number>,
  isRelinking: boolean,
): Promise<number[]> => {
  const saved = readArticleOtts()
  if (saved && !isRelinking) {
    return saved
  }
  console.log(`Finding tips with an English Wikipedia article`)
  const tips = tree.otts
    .filter((ott, node) => ott && !hasChildren[node] && !known.has(ott))
    .values()
    .map(String)
    .toArray()
  const otts = (await findItemsWithArticles(tips)).map(([, ott]) => Number(ott))
  writeArticleOtts(otts)
  return otts
}

const fetchNewDetails = async (pending: number[]): Promise<void> => {
  console.log(`Fetching details for ${pending.length} taxa`)
  await forEachQueryBatch(pending, `Taxa`, async batch => {
    appendWikidataTaxa(await fetchTaxonDetails({ otts: batch }))
    appendFetchedOtts(batch)
  })
}

/**
 * Links items to the nodes that no fetched item has the OTT of, when relinking
 * or when no links exist. Relinking first forgets the rows fetched for the
 * previous links
 */
const relink = async (
  tree: DatedTree,
  hasChildren: Uint8Array,
  isRelinking: boolean,
): Promise<void> => {
  const links = readWikidataLinks()
  if (links && !isRelinking) {
    return
  }
  if (links) {
    removeLinkedRows(links)
  }
  const linkedOtts = new Set(readWikidataTaxa().map(({ ott }) => ott))
  writeWikidataLinks(await findLinks(tree, hasChildren, linkedOtts))
}

/**
 * Fetches the names and details of the linked items that lack rows for their
 * linked OTT. An item can have rows for its own OTT before it's linked to
 * another node
 */
const fetchLinkedItems = async (): Promise<void> => {
  const fetchedPairs = new Set(
    readWikidataTaxa().map(({ item, ott }) => `${item} ${ott}`),
  )
  const pendingLinks = (readWikidataLinks() ?? []).filter(
    ({ item, ott }) => !fetchedPairs.has(`${item} ${ott}`),
  )
  console.log(`Fetching ${pendingLinks.length} linked items`)
  await forEachQueryBatch(pendingLinks, `Linked items`, async batch => {
    appendWikidataCommonNames(await fetchLinkedCommonNames(batch))
    appendWikidataTaxa(await fetchTaxonDetails({ links: batch }))
  })
}

await main()
