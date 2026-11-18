import type { DatedTree } from './dated-tree.ts'

// The most intruders a lost clade's node may hold, as a share of the clade's
// own tips there
const MAX_INTRUDER_SHARE = 0.25

// Names the dated tree's unnamed nodes that are clades of the Open Tree
// synthesis whose labels the dated tree lost, such as Carnivora. Each such
// clade goes to the most recent common ancestor of its tips in the dated tree.
// That node can also hold intruders: tips the dated tree placed there that the
// synthesis places outside the clade. A clade with too many intruders, or with
// fewer than two tips in the dated tree, stays unnamed. Returns each named
// clade's OTT with its count of intruders
export const nameSynthesisClades = (
  dated: DatedTree,
  synthesis: DatedTree,
): Map<number, number> => {
  const datedHasChildren = findParents(dated)
  const datedTips = new Map<number, number>()
  for (const [node, ott] of dated.otts.entries()) {
    if (ott && !datedHasChildren[node]) {
      datedTips.set(ott, node)
    }
  }
  const datedTipCounts = countTips(dated, datedHasChildren)
  const datedDepths = new Int32Array(dated.parents.length)
  for (let node = 1; node < dated.parents.length; node++) {
    datedDepths[node] = datedDepths[dated.parents[node]!]! + 1
  }
  const findCommonAncestor = (first: number, second: number): number => {
    let [deep, shallow] =
      datedDepths[first]! >= datedDepths[second]!
        ? [first, second]
        : [second, first]
    while (datedDepths[deep]! > datedDepths[shallow]!) {
      deep = dated.parents[deep]!
    }
    while (deep !== shallow) {
      deep = dated.parents[deep]!
      shallow = dated.parents[shallow]!
    }
    return deep
  }

  // Each synthesis node's tips that the dated tree has, counted, and the
  // dated tree's common ancestor of them
  const size = synthesis.parents.length
  const synthesisHasChildren = findParents(synthesis)
  const presentTips = new Uint32Array(size)
  const ancestors = new Int32Array(size).fill(-1)
  for (let node = size - 1; node >= 0; node--) {
    if (!synthesisHasChildren[node]) {
      const tip = datedTips.get(synthesis.otts[node]!)
      if (tip !== undefined) {
        presentTips[node] = 1
        ancestors[node] = tip
      }
    }
    const parent = synthesis.parents[node]!
    if (parent !== -1 && presentTips[node]) {
      presentTips[parent]! += presentTips[node]!
      ancestors[parent] =
        ancestors[parent] === -1
          ? ancestors[node]!
          : findCommonAncestor(ancestors[parent]!, ancestors[node]!)
    }
  }

  const namedOtts = new Set(dated.otts)
  const intruders = new Map<number, number>()
  for (let node = 0; node < size; node++) {
    const ott = synthesis.otts[node]!
    const tips = presentTips[node]!
    if (!synthesisHasChildren[node] || !ott || namedOtts.has(ott) || tips < 2) {
      continue
    }
    const clade = ancestors[node]!
    const extraTips = datedTipCounts[clade]! - tips
    if (extraTips <= tips * MAX_INTRUDER_SHARE && !dated.otts[clade]) {
      dated.otts[clade] = ott
      dated.names[clade] = synthesis.names[node]!
      namedOtts.add(ott)
      intruders.set(ott, extraTips)
    }
  }
  return intruders
}

const findParents = (tree: DatedTree): Uint8Array => {
  const hasChildren = new Uint8Array(tree.parents.length)
  for (let node = 1; node < tree.parents.length; node++) {
    hasChildren[tree.parents[node]!] = 1
  }
  return hasChildren
}

const countTips = (tree: DatedTree, hasChildren: Uint8Array): Uint32Array => {
  const counts = new Uint32Array(tree.parents.length)
  for (let node = tree.parents.length - 1; node >= 0; node--) {
    if (!hasChildren[node]) {
      counts[node] = 1
    }
    if (node > 0) {
      counts[tree.parents[node]!]! += counts[node]!
    }
  }
  return counts
}
