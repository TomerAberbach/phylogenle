import { indexNodesByOtt } from '../../app/game/tree.ts'
import { markParents } from './dated-tree.ts'
import type { DatedTree } from './dated-tree.ts'

/**
 * Moves each tip that the Open Tree synthesis places only by the taxonomy,
 * directly under a named taxon above its genus that splits
 * `MIN_UNRESOLVED_CHILDREN` or more ways, to that taxon's node in the Dated
 * tree. The Dated tree resolved such a split at random, so the tip's place
 * among the taxon's other members says nothing true. On the taxon's node, the
 * tip splits from them at the taxon's age. Returns how many tips moved
 */
export const attachTaxonomyPlacedTips = (
  dated: DatedTree,
  synthesis: DatedTree,
): number => {
  const synthesisChildCounts = new Uint32Array(synthesis.parents.length)
  for (let node = 1; node < synthesis.parents.length; node++) {
    synthesisChildCounts[synthesis.parents[node]!]! += 1
  }
  const synthesisNodes = indexNodesByOtt(synthesis.otts)
  const datedNodes = indexNodesByOtt(dated.otts)
  const datedHasChildren = markParents(dated)
  let moved = 0
  for (let tip = 0; tip < dated.parents.length; tip++) {
    const ott = dated.otts[tip]!
    const node = synthesisNodes.get(ott)
    if (datedHasChildren[tip] || !ott || node === undefined) {
      continue
    }
    const parent = synthesis.parents[node]!
    const taxonOtt = synthesis.otts[parent]
    if (
      !taxonOtt ||
      synthesisChildCounts[parent]! < MIN_UNRESOLVED_CHILDREN ||
      isGenusOf(synthesis.names[parent]!, dated.names[tip]!)
    ) {
      continue
    }
    const taxon = datedNodes.get(taxonOtt)
    if (
      taxon !== undefined &&
      dated.parents[tip] !== taxon &&
      holds(dated, taxon, tip)
    ) {
      dated.parents[tip] = taxon
      moved++
    }
  }
  return moved
}

/**
 * The fewest children of a taxon whose split the Dated tree had to resolve.
 * With two, the synthesis already says which tips are closest
 */
const MIN_UNRESOLVED_CHILDREN = 3

/**
 * Whether the taxon is the species' genus or a part of it, such as
 * "Saccharum officinarum complex", where a random order says little
 */
const isGenusOf = (taxonName: string, speciesName: string): boolean => {
  const genus = speciesName.split(` `)[0]!
  return taxonName === genus || taxonName.startsWith(`${genus} `)
}

/** Whether `ancestor` is one of the node's ancestors */
const holds = (tree: DatedTree, ancestor: number, node: number): boolean => {
  for (let current = tree.parents[node]!; current !== -1;) {
    if (current === ancestor) {
      return true
    }
    current = tree.parents[current]!
  }
  return false
}
