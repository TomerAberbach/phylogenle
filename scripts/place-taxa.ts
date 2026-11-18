import {
  computeDepths,
  countTips,
  findCommonAncestor,
  findParents,
} from '../app/tree.ts'
import type { DatedTree } from './dated-tree.ts'

// The most a placed taxon's node may differ from the taxon, counting its
// members outside the node and the node's intruders, as a share of its members
const MAX_ERROR_SHARE = 0.25

export type Placement = { ott: number; node: number; intruders: number }

// Places each Broken taxon at the node of the dated tree that best matches its
// members in the taxonomy: the node with the fewest of its members outside
// plus Intruders inside. Taking the node that holds every member instead
// would let a few misplaced species pull a taxon such as Agaricales far down
// the tree. A taxon is left out when the best node still differs from it by
// too much, or already has a name. Where taxa share a node, the closest match
// takes it. `taxonParents` holds each OTT's parent in the taxonomy, or 0
export const placeBrokenTaxa = (
  tree: DatedTree,
  taxonParents: Int32Array,
  brokenOtts: Iterable<number>,
): Placement[] => {
  const broken = new Set(brokenOtts)
  const hasChildren = findParents(tree)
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

  const tipCounts = countTips(tree)
  const best = new Map<number, Placement & { error: number }>()
  for (const [ott, tips] of members) {
    if (tips.length < 2) {
      continue
    }
    // Members at or below each node. A node with too many tips can't match,
    // and neither can its ancestors
    const maxTips = tips.length * (1 + MAX_ERROR_SHARE)
    const inside = new Map<number, number>()
    for (const tip of tips) {
      for (
        let node = tree.parents[tip]!;
        node !== -1 && tipCounts[node]! <= maxTips;
        node = tree.parents[node]!
      ) {
        inside.set(node, (inside.get(node) ?? 0) + 1)
      }
    }
    let match: (Placement & { error: number }) | undefined
    for (const [node, count] of inside) {
      const error = tips.length + tipCounts[node]! - 2 * count
      if (!match || error < match.error) {
        match = { ott, node, intruders: tipCounts[node]! - count, error }
      }
    }
    if (
      !match ||
      match.error > tips.length * MAX_ERROR_SHARE ||
      tree.otts[match.node]
    ) {
      continue
    }
    const current = best.get(match.node)
    if (!current || match.error < current.error) {
      best.set(match.node, match)
    }
  }
  return best
    .values()
    .map(({ ott, node, intruders }) => ({ ott, node, intruders }))
    .toArray()
}

// The taxonomy's taxa in order, with each parent before its children
export type TaxonomyOrder = { otts: Int32Array; parents: Int32Array }

// Matches each taxon the tree has no node for to the named node whose tips
// are exactly its members, such as a genus with one species to the species,
// or a family that is all of its order to the order. Returns the OTT of each
// match's node by the taxon's OTT
export const matchSameNodeTaxa = (
  tree: DatedTree,
  taxonomy: TaxonomyOrder,
): Map<number, number> => {
  const size = taxonomy.otts.length
  const rows = new Map<number, number>()
  for (let row = 0; row < size; row++) {
    rows.set(taxonomy.otts[row]!, row)
  }
  const named = new Set(tree.otts)
  const hasChildren = findParents(tree)
  const counts = new Uint32Array(size)
  const ancestors = new Int32Array(size).fill(-1)
  for (const [node, ott] of tree.otts.entries()) {
    const row = rows.get(ott)
    if (ott && !hasChildren[node] && row !== undefined) {
      counts[row] = 1
      ancestors[row] = node
    }
  }
  const depths = computeDepths(tree)
  for (let row = size - 1; row >= 0; row--) {
    const parent = rows.get(taxonomy.parents[row]!)
    if (parent === undefined || !counts[row]) {
      continue
    }
    counts[parent]! += counts[row]!
    ancestors[parent] =
      ancestors[parent] === -1
        ? ancestors[row]!
        : findCommonAncestor(tree, depths, ancestors[parent]!, ancestors[row]!)
  }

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
