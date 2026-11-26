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
 * Tree patch placed them with a source. Returns the tree without the splits
 * left with no tips, which would count as tips themselves
 */
export const attachTaxonomyPlacedTips = (
  dated: DatedTree,
  synthesis: DatedTree,
  patchedOtts: ReadonlySet<number>,
): DatedTree => {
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
  return removeEmptySplits(dated, datedHasChildren)
}

/**
 * Removes the nodes that had children but have no tips left, keeping the rest
 * in order
 */
const removeEmptySplits = (
  tree: DatedTree,
  hadChildren: Uint8Array,
): DatedTree => {
  const size = tree.parents.length
  const isKept = new Uint8Array(size)
  // Children come after their parent, so each is decided before it
  for (let node = size - 1; node >= 0; node--) {
    if (!hadChildren[node]) {
      isKept[node] = 1
    }
    if (isKept[node] && tree.parents[node] !== -1) {
      isKept[tree.parents[node]!] = 1
    }
  }
  const keptNodes = isKept
    .keys()
    .filter(node => isKept[node])
    .toArray()
  const renumbered = new Int32Array(size)
  for (const [index, node] of keptNodes.entries()) {
    renumbered[node] = index
  }
  return {
    parents: Int32Array.from(keptNodes, node =>
      tree.parents[node] === -1 ? -1 : renumbered[tree.parents[node]!]!,
    ),
    ages: Float64Array.from(keptNodes, node => tree.ages[node]!),
    otts: Int32Array.from(keptNodes, node => tree.otts[node]!),
    names: keptNodes.map(node => tree.names[node]!),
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
