import { countTips, markParents } from '../../app/game/tree.ts'
import { findTipAncestors } from './dated-tree.ts'
import type { DatedTree } from './dated-tree.ts'

/**
 * Places each Broken taxon at the node of the Dated tree that best matches its
 * members in the taxonomy: the node with the fewest of its members outside
 * plus Intruders inside. Taking the node that holds every member instead
 * would let a few misplaced species pull a taxon such as Agaricales far down
 * the tree. A taxon is left out when the best node still differs from it by
 * too much, or already has a name. Where taxa share a node, the closest Placement
 * takes it. `taxonParents` holds each OTT's parent in the taxonomy, or 0
 */
export const placeBrokenTaxa = (
  tree: DatedTree,
  taxonParents: Int32Array,
  brokenOtts: Iterable<number>,
): Placement[] => {
  const tipCounts = countTips(tree)
  const best = new Map<number, ScoredPlacement>()
  for (const [ott, members] of listBrokenTaxonMembers(
    tree,
    taxonParents,
    new Set(brokenOtts),
  )) {
    const placement = findBestNode(tree, tipCounts, ott, members)
    if (
      !placement ||
      placement.error > members.length * MAX_ERROR_SHARE ||
      tree.otts[placement.node]
    ) {
      continue
    }
    const current = best.get(placement.node)
    if (!current || placement.error < current.error) {
      best.set(placement.node, placement)
    }
  }
  return best
    .values()
    .map(({ ott, node, intruders }) => ({ ott, node, intruders }))
    .toArray()
}

/**
 * Matches each taxon the tree has no node for to the named node whose tips
 * are exactly its members, such as a genus with one species to the species,
 * or a family that is all of its order to the order. Returns the OTT of each
 * node it matches by the taxon's OTT
 */
export const matchSameNodeTaxa = (
  tree: DatedTree,
  taxonomy: TaxonomyOrder,
): Map<number, number> => {
  const size = taxonomy.otts.length
  const { tipCounts: counts, ancestors } = findTaxonTipAncestors(tree, taxonomy)

  const named = new Set(tree.otts)
  const tipCounts = countTips(tree)
  const matches = new Map<number, number>()
  for (let row = 0; row < size; row++) {
    const ott = taxonomy.otts[row]!
    const node = ancestors[row]!
    if (
      node !== -1 &&
      !named.has(ott) &&
      tree.otts[node] &&
      tipCounts[node] === counts[row]
    ) {
      matches.set(ott, tree.otts[node])
    }
  }
  return matches
}

/**
 * The tips of the Dated tree inside each Broken taxon in the taxonomy, by the
 * taxon's OTT
 */
const listBrokenTaxonMembers = (
  tree: DatedTree,
  taxonParents: Int32Array,
  broken: ReadonlySet<number>,
): Map<number, number[]> => {
  const hasChildren = markParents(tree)
  const members = new Map<number, number[]>()
  for (let node = 0; node < tree.parents.length; node++) {
    if (hasChildren[node] || !tree.otts[node]) {
      continue
    }
    for (
      let taxon = taxonParents[tree.otts[node]!] ?? 0;
      taxon > 0;
      taxon = taxonParents[taxon] ?? 0
    ) {
      if (broken.has(taxon)) {
        const tips = members.get(taxon) ?? []
        tips.push(node)
        members.set(taxon, tips)
      }
    }
  }
  return members
}

/**
 * The node with the fewest of the taxon's `members` outside plus Intruders
 * inside, or none for a taxon with fewer than two members
 */
const findBestNode = (
  tree: DatedTree,
  tipCounts: Uint32Array,
  ott: number,
  members: number[],
): ScoredPlacement | undefined => {
  if (members.length < 2) {
    return undefined
  }
  // Members at or below each node. A node with too many tips can't match,
  // and neither can its ancestors
  const maxTips = members.length * (1 + MAX_ERROR_SHARE)
  const inside = new Map<number, number>()
  for (const tip of members) {
    for (
      let node = tree.parents[tip]!;
      node !== -1 && tipCounts[node]! <= maxTips;
      node = tree.parents[node]!
    ) {
      inside.set(node, (inside.get(node) ?? 0) + 1)
    }
  }
  let best: ScoredPlacement | undefined
  for (const [node, count] of inside) {
    const error = members.length + tipCounts[node]! - 2 * count
    if (!best || error < best.error) {
      best = { ott, node, intruders: tipCounts[node]! - count, error }
    }
  }
  return best
}

/**
 * For each row of the taxonomy, how many of the tree's tips the taxon holds and
 * their most recent common ancestor in the tree, or -1 when it holds none
 */
const findTaxonTipAncestors = (
  tree: DatedTree,
  taxonomy: TaxonomyOrder,
): { tipCounts: Uint32Array; ancestors: Int32Array } => {
  const size = taxonomy.otts.length
  const rows = new Map<number, number>()
  for (let row = 0; row < size; row++) {
    rows.set(taxonomy.otts[row]!, row)
  }
  const parentRows = taxonomy.parents.map(parent => rows.get(parent) ?? -1)
  const hasChildren = markParents(tree)
  const tipOfRow = new Int32Array(size).fill(-1)
  for (const [node, ott] of tree.otts.entries()) {
    const row = rows.get(ott)
    if (ott && !hasChildren[node] && row !== undefined) {
      tipOfRow[row] = node
    }
  }
  return findTipAncestors(tree, parentRows, tipOfRow)
}

type ScoredPlacement = Placement & { error: number }

export type Placement = { ott: number; node: number; intruders: number }

/** The taxonomy's taxa in order, with each parent before its children */
export type TaxonomyOrder = { otts: Int32Array; parents: Int32Array }

/**
 * The most a placed taxon's node may differ from the taxon, counting its
 * members outside the node and the node's Intruders, as a share of its members
 */
const MAX_ERROR_SHARE = 0.25
