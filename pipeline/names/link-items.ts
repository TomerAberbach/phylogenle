import { readIgnoredCommonNames } from '../files/data-files.ts'
import { SYNONYMS_PATH, TAXONOMY_PATH } from '../files/paths.ts'
import {
  fetchCommonNameTaxa,
  fetchTaxonNames,
  findItemsByOtt,
  findOttlessItemsBySourceId,
} from '../sources/wikidata.ts'
import type { ItemOtt } from '../sources/wikidata.ts'
import type { DatedTree } from '../tree/dated-tree.ts'
import { matchSameNodeTaxa } from '../tree/place-taxa.ts'
import { forEachSynonym, forEachTaxon } from '../tree/taxonomy.ts'
import {
  keepLinksWithTaxonNames,
  parseSourceIds,
  resolveLinks,
  SOURCE_PROPERTIES,
} from './wikidata-links.ts'

/**
 * Links items to the tree's nodes that no fetched item has the OTT of: items
 * with another taxonomy's ID, using NCBI's alone for tips, since tips are
 * many, items whose taxon is all of a node the tree names otherwise, and items
 * for a common name of either. `linkedOtts` are the OTTs that fetched items
 * have
 */
export const findLinks = async (
  tree: DatedTree,
  hasChildren: Uint8Array,
  linkedOtts: ReadonlySet<number>,
): Promise<Link[]> => {
  const unlinked = new Set(tree.otts.filter(ott => ott && !linkedOtts.has(ott)))
  const internal = new Set(
    tree.otts.filter((ott, node) => ott && hasChildren[node]),
  )
  const { taxonomy, sourceIds, taxonNames } = await readTaxonomy(
    unlinked,
    internal,
  )
  console.log(`Linking items to ${unlinked.size} nodes`)
  const idLinks = await matchSourceIds(sourceIds, taxonNames)

  const sameNodeOtts = matchSameNodeTaxa(tree, taxonomy)
  console.log(`Linking items of ${sameNodeOtts.size} taxa to their nodes`)
  const sameNodeLinks = (
    await findItemsByOtt(sameNodeOtts.keys().map(String).toArray())
  ).map(([item, ott]) => ({ item, ott: sameNodeOtts.get(Number(ott))! }))

  const ottsByItem = resolveLinks([...idLinks, ...sameNodeLinks])
  const commonNameLinks = resolveLinks(
    await matchCommonNames(ottsByItem, sameNodeOtts),
  )
  return listLinks(idLinks, sameNodeLinks, ottsByItem, commonNameLinks)
}

/**
 * Reads the taxonomy's tree, and indexes the `unlinked` taxa by their IDs in
 * other taxonomies, using NCBI's alone for taxa outside `internal`. Returns
 * the OTTs with each ID, such as `ncbi:8570`, and each indexed taxon's
 * lowercased name
 */
const readTaxonomy = async (
  unlinked: ReadonlySet<number>,
  internal: ReadonlySet<number>,
): Promise<{
  taxonomy: { otts: Int32Array; parents: Int32Array }
  sourceIds: Map<string, number[]>
  taxonNames: Map<number, Set<string>>
}> => {
  const sourceIds = new Map<string, number[]>()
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
  return {
    taxonomy: {
      otts: Int32Array.from(otts),
      parents: Int32Array.from(parents),
    },
    sourceIds,
    taxonNames,
  }
}

/**
 * Each linked item, its node's OTT, and how it was linked. An item
 * linked by ID or by the same node takes precedence over one linked by a
 * common name
 */
const listLinks = (
  idLinks: ItemOtt[],
  sameNodeLinks: ItemOtt[],
  ottsByItem: ReadonlyMap<string, number>,
  commonNameLinks: ReadonlyMap<string, number>,
): Link[] => {
  const via = new Map<string, Link[`via`]>([
    ...idLinks.map(({ item }) => [item, `id`] as const),
    ...sameNodeLinks.map(({ item }) => [item, `same node`] as const),
  ])
  return [
    ...ottsByItem
      .entries()
      .map(([item, ott]) => ({ item, ott, via: via.get(item)! })),
    ...commonNameLinks
      .entries()
      .filter(([item]) => !ottsByItem.has(item))
      .map(([item, ott]) => ({ item, ott, via: `common name` as const })),
  ]
}

/** A Link: an item linked to a node no item has the OTT of, and how */
export type Link = ItemOtt & {
  via: `id` | `same node` | `common name`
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
): Promise<ItemOtt[]> => {
  const links = await linkItemsBySourceId(sourceIds)
  const itemNames = await fetchLowercasedTaxonNames([
    ...new Set(links.map(({ item }) => item)),
  ])
  await forEachSynonym(SYNONYMS_PATH, ({ ott, name }) => {
    taxonNames.get(ott)?.add(name.toLowerCase())
  })
  return keepLinksWithTaxonNames(links, itemNames, taxonNames)
}

/**
 * Links each item without an OTT to the OTTs that share one of its IDs in
 * another taxonomy
 */
const linkItemsBySourceId = async (
  sourceIds: ReadonlyMap<string, number[]>,
): Promise<ItemOtt[]> => {
  const links: ItemOtt[] = []
  for (const [source, property] of Object.entries(SOURCE_PROPERTIES)) {
    const ids = sourceIds
      .keys()
      .filter(sourceId => sourceId.startsWith(`${source}:`))
      .map(sourceId => sourceId.slice(source.length + 1))
      .toArray()
    for (const [item, id] of await findOttlessItemsBySourceId(property, ids)) {
      for (const ott of sourceIds.get(`${source}:${id}`) ?? []) {
        links.push({ item, ott })
      }
    }
  }
  return links
}

/** Each item's scientific names, lowercased */
const fetchLowercasedTaxonNames = async (
  items: string[],
): Promise<Map<string, string[]>> =>
  new Map(
    Map.groupBy(await fetchTaxonNames(items), ([item]) => item)
      .entries()
      .map(([item, rows]) => [
        item,
        rows.map(([, name]) => name.toLowerCase()),
      ]),
  )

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
): Promise<ItemOtt[]> => {
  const statements = await fetchCommonNameTaxa()
  const ignored = new Set(
    readIgnoredCommonNames().map(({ item, taxon }) => `${item} ${taxon}`),
  )
  const links: ItemOtt[] = []
  for (const { item, taxon, ott } of statements) {
    if (ignored.has(`${item} ${taxon}`)) {
      continue
    }
    const linked =
      ott === undefined ? ottsByItem.get(taxon) : (sameNodeOtts.get(ott) ?? ott)
    if (linked) {
      links.push({ item, ott: linked })
    }
  }
  return links
}
