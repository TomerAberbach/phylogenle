import { countTips, markParents } from '../../app/game/tree.ts'
import { findTipAncestors } from './dated-tree.ts'
import type { DatedTree } from './dated-tree.ts'

/**
 * Names the Dated tree's unnamed nodes that are clades of the Open Tree
 * synthesis whose labels the Dated tree lost, such as Carnivora. Each such
 * clade goes to the most recent common ancestor of its tips in the Dated tree.
 * That node can also hold Intruders: tips the Dated tree placed there that the
 * synthesis places outside the clade. A clade with too many Intruders, or with
 * fewer than two tips in the Dated tree, stays unnamed. Returns each named
 * clade's OTT with its count of Intruders
 */
export const nameSynthesisClades = (
  dated: DatedTree,
  synthesis: DatedTree,
): Map<number, number> => {
  const size = synthesis.parents.length
  const synthesisHasChildren = markParents(synthesis)
  const { tipCounts: presentTips, ancestors } = findTipAncestors(
    dated,
    synthesis.parents,
    matchSynthesisTips(dated, synthesis, synthesisHasChildren),
  )
  const datedTipCounts = countTips(dated)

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

/**
 * The Dated tree's tip for each tip of the synthesis, by the synthesis's node,
 * or -1 for a node that is no tip of both
 */
const matchSynthesisTips = (
  dated: DatedTree,
  synthesis: DatedTree,
  synthesisHasChildren: Uint8Array,
): Int32Array => {
  const datedHasChildren = markParents(dated)
  const datedTips = new Map<number, number>()
  for (const [node, ott] of dated.otts.entries()) {
    if (ott && !datedHasChildren[node]) {
      datedTips.set(ott, node)
    }
  }
  const size = synthesis.parents.length
  const datedTipOfNode = new Int32Array(size).fill(-1)
  for (let node = 0; node < size; node++) {
    if (!synthesisHasChildren[node]) {
      datedTipOfNode[node] = datedTips.get(synthesis.otts[node]!) ?? -1
    }
  }
  return datedTipOfNode
}

/**
 * The most Intruders a Lost clade's node may hold, as a share of the clade's
 * own tips there
 */
const MAX_INTRUDER_SHARE = 0.25
