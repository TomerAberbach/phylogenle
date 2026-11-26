// Fetches, into data/raw/, the English common names of Wikidata taxa with an
// Open Tree Taxonomy ID, and the label, scientific name, rank, English
// Wikipedia article, and photo of each taxon that has a common name or is a
// named internal node of the Dated tree. Internal nodes are fetched whether or
// not they have a common name, because Wikidata lacks one for many well-known
// clades, such as owls. Then fetches the items findLinks links to nodes that
// no item has the OTT of. Asks only about what it hasn't asked about before,
// such as the tips a Tree patch adds, and fetches only new taxa and links.
// With --rescan, asks about every tip and link again and fetches every linked
// item again, to find what Wikidata gained since, such as an article about a
// tip
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import {
  appendFetchedOtts,
  appendWikidataCommonNames,
  appendWikidataTaxa,
  deleteSavedStatements,
  readFetchedOtts,
  readWikidataCommonNames,
  readWikidataLinks,
  readWikidataTaxa,
  removeLinkedRows,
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
import type { ItemOtt } from '../pipeline/sources/wikidata.ts'
import { markParents } from '../pipeline/tree/dated-tree.ts'
import type { DatedTree } from '../pipeline/tree/dated-tree.ts'

const main = async (): Promise<void> => {
  await mkdir(RAW_DIRECTORY, { recursive: true })
  // Throws on an unknown flag
  const { rescan } = parseArgs({
    options: { rescan: { type: `boolean`, default: false } },
  }).values
  if (rescan) {
    deleteSavedStatements()
  }
  await fetchCommonNames()
  const tree = await loadDatedTree()
  const hasChildren = markParents(tree)
  await fetchNewDetails(await listOttsToFetch(tree, hasChildren))
  await updateLinks(tree, hasChildren, rescan)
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
): Promise<number[]> => {
  const otts = new Set(readWikidataCommonNames().map(({ ott }) => ott))
  for (const [node, ott] of tree.otts.entries()) {
    if (ott && ott < FIRST_SUGGESTED_OTT && hasChildren[node]) {
      otts.add(ott)
    }
  }
  for (const ott of await findTipsWithArticles(tree, hasChildren, otts)) {
    otts.add(ott)
  }
  return [...otts.difference(readFetchedOtts())]
}

/**
 * The OTTs of tips whose items have an English Wikipedia article, such as the
 * cheetah's, though Wikidata gives them no English common name, leaving out
 * the OTTs in `known`
 */
const findTipsWithArticles = async (
  tree: DatedTree,
  hasChildren: Uint8Array,
  known: ReadonlySet<number>,
): Promise<number[]> => {
  const tips = tree.otts
    .filter((ott, node) => ott && !hasChildren[node] && !known.has(ott))
    .values()
    .map(String)
    .toArray()
  return (await findItemsWithArticles(tips)).map(([, ott]) => Number(ott))
}

const fetchNewDetails = async (pending: number[]): Promise<void> => {
  console.log(`Fetching details for ${pending.length} taxa`)
  await forEachQueryBatch(pending, `Taxa`, async batch => {
    appendWikidataTaxa(await fetchTaxonDetails({ otts: batch }))
    appendFetchedOtts(batch)
  })
}

/**
 * Links items to the nodes that no fetched item has the OTT of, and forgets
 * the rows fetched for links that are gone, or for every previous link when
 * rescanning
 */
const updateLinks = async (
  tree: DatedTree,
  hasChildren: Uint8Array,
  isRescanning: boolean,
): Promise<void> => {
  const previous = readWikidataLinks()
  const previousKeys = new Set(previous.map(toKey))
  const linkedOtts = new Set(
    readWikidataTaxa()
      .filter(taxon => !previousKeys.has(toKey(taxon)))
      .map(({ ott }) => ott),
  )
  const links = await findLinks(tree, hasChildren, linkedOtts)
  const keys = new Set(links.map(toKey))
  const gone = previous.filter(link => !keys.has(toKey(link)))
  console.log(
    `${gone.length} links are gone, and ${keys.difference(previousKeys).size} are new`,
  )
  const forgotten = isRescanning ? previous : gone
  if (forgotten.length > 0) {
    removeLinkedRows(forgotten)
  }
  writeWikidataLinks(links)
}

/**
 * Fetches the names and details of the linked items that lack rows for their
 * linked OTT. An item can have rows for its own OTT before it's linked to
 * another node
 */
const fetchLinkedItems = async (): Promise<void> => {
  const fetchedPairs = new Set(readWikidataTaxa().map(toKey))
  const pendingLinks = readWikidataLinks().filter(
    link => !fetchedPairs.has(toKey(link)),
  )
  console.log(`Fetching ${pendingLinks.length} linked items`)
  await forEachQueryBatch(pendingLinks, `Linked items`, async batch => {
    appendWikidataCommonNames(await fetchLinkedCommonNames(batch))
    appendWikidataTaxa(await fetchTaxonDetails({ links: batch }))
  })
}

/** Identifies an item's row for an OTT */
const toKey = ({ item, ott }: ItemOtt): string => `${item} ${ott}`

await main()
