import { indexNodesByOtt } from '../../app/game/tree.ts'
import { markParents } from './dated-tree.ts'
import type { DatedTree } from './dated-tree.ts'

/**
 * Moves each tip that the Open Tree synthesis places only by the taxonomy,
 * directly under a named taxon above its genus that splits
 * `MIN_UNRESOLVED_CHILDREN` or more ways, up to its nearest named ancestor
 * within that taxon. The Dated tree resolved such a split at random, so the
 * unnamed splits between the tip and that ancestor say nothing true. The tip
 * never leaves a named Clade. Leaves the tips of `patchedOtts` alone, since a
 * Tree patch placed them with a source
 */
export const attachTaxonomyPlacedTips = (
  dated: DatedTree,
  synthesis: DatedTree,
  patchedOtts: ReadonlySet<number>,
): void => {
  const synthesisChildCounts = new Uint32Array(synthesis.parents.length)
  for (let node = 1; node < synthesis.parents.length; node++) {
    synthesisChildCounts[synthesis.parents[node]!]! += 1
  }
  const synthesisNodes = indexNodesByOtt(synthesis.otts)
  const datedNodes = indexNodesByOtt(dated.otts)
  const datedHasChildren = markParents(dated)
  for (let tip = 0; tip < dated.parents.length; tip++) {
    const ott = dated.otts[tip]!
    const node = synthesisNodes.get(ott)
    if (datedHasChildren[tip] || node === undefined || patchedOtts.has(ott)) {
      continue
    }
    const parent = synthesis.parents[node]!
    const taxon = datedNodes.get(synthesis.otts[parent]!)
    if (
      taxon === undefined ||
      synthesisChildCounts[parent]! < MIN_UNRESOLVED_CHILDREN ||
      isGenusOf(synthesis.names[parent]!, dated.names[tip]!)
    ) {
      continue
    }
    const named = findNamedAncestor(dated, tip)
    if (named === taxon || (named !== -1 && holds(dated, taxon, named))) {
      dated.parents[tip] = named
    }
  }
}

/** The node's nearest ancestor with a name, or -1 when none has one */
const findNamedAncestor = (tree: DatedTree, node: number): number => {
  let ancestor = tree.parents[node]!
  while (ancestor !== -1 && !tree.otts[ancestor]) {
    ancestor = tree.parents[ancestor]!
  }
  return ancestor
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
