import { computeDepths, findCommonAncestor } from '../../app/game/tree.ts'

/**
 * Keeps the nodes `keep` selects and every node where the lineages of two kept
 * nodes meet, so the most recent common ancestor of any two kept nodes, and its
 * age, stays in the tree. Every other node is collapsed into its parent
 */
export const induceSubtree = (
  tree: DatedTree,
  keep: (node: number) => boolean,
): DatedTree => {
  const size = tree.parents.length
  const isKept = new Uint8Array(size)
  for (let node = 0; node < size; node++) {
    isKept[node] = keep(node) ? 1 : 0
  }
  // How many of each node's children have a kept node at or below them
  const keptBranches = new Uint32Array(size)
  for (let node = size - 1; node > 0; node--) {
    if (isKept[node] || keptBranches[node]! > 0) {
      keptBranches[tree.parents[node]!]!++
    }
  }

  // The subtree index of each node's nearest kept ancestor, or of the node
  // itself when it's kept
  const nearest = new Int32Array(size).fill(-1)
  const kept: number[] = []
  const parents: number[] = []
  for (let node = 0; node < size; node++) {
    const parent = tree.parents[node]!
    const inherited = parent === -1 ? -1 : nearest[parent]!
    if (isKept[node] || keptBranches[node]! >= 2) {
      nearest[node] = kept.length
      kept.push(node)
      parents.push(inherited)
    } else {
      nearest[node] = inherited
    }
  }

  return {
    parents: Int32Array.from(parents),
    ages: Float64Array.from(kept, node => tree.ages[node]!),
    otts: Int32Array.from(kept, node => tree.otts[node]!),
    names: kept.map(node => tree.names[node]!),
  }
}

/**
 * For each node of another hierarchy, such as the taxonomy, how many of the
 * Dated tree's tips it holds and their most recent common ancestor in the
 * Dated tree, or -1 when it holds none. `parents` holds each node's parent in
 * the hierarchy, or -1, with every parent before its children. `tips` holds
 * the Dated tree's tip that each node is, or -1
 */
export const findTipAncestors = (
  tree: DatedTree,
  parents: Int32Array,
  tips: Int32Array,
): { tipCounts: Uint32Array; ancestors: Int32Array } => {
  const size = parents.length
  const tipCounts = new Uint32Array(size)
  const ancestors = new Int32Array(size).fill(-1)
  for (let node = 0; node < size; node++) {
    if (tips[node] !== -1) {
      tipCounts[node] = 1
      ancestors[node] = tips[node]!
    }
  }
  const depths = computeDepths(tree)
  for (let node = size - 1; node >= 0; node--) {
    const parent = parents[node]!
    if (parent === -1 || !tipCounts[node]) {
      continue
    }
    tipCounts[parent]! += tipCounts[node]!
    ancestors[parent] =
      ancestors[parent] === -1
        ? ancestors[node]!
        : findCommonAncestor(tree, depths, ancestors[parent]!, ancestors[node]!)
  }
  return { tipCounts, ancestors }
}

/** Whether `ancestor` is `node` or contains it */
export const isAncestor = (
  tree: Parameters<typeof findCommonAncestor>[0],
  depths: Int32Array,
  ancestor: number,
  node: number,
): boolean => findCommonAncestor(tree, depths, ancestor, node) === ancestor

/** Whether each node has children, by node */
export const markParents = (tree: DatedTree): Uint8Array => {
  const hasChildren = new Uint8Array(tree.parents.length)
  for (let node = 1; node < tree.parents.length; node++) {
    hasChildren[tree.parents[node]!] = 1
  }
  return hasChildren
}

/** How many tips each node has at or below it */
export const countTips = (tree: DatedTree): Uint32Array => {
  const counts = new Uint32Array(tree.parents.length)
  for (let node = tree.parents.length - 1; node >= 0; node--) {
    if (counts[node] === 0) {
      counts[node] = 1
    }
    if (node > 0) {
      counts[tree.parents[node]!]! += counts[node]!
    }
  }
  return counts
}

/**
 * A tree whose nodes are stored in arrays indexed by node, with every parent
 * before its children. The root's parent is -1
 */
export type DatedTree = {
  parents: Int32Array
  /**
   * Millions of years before the present. Every tip is a living taxon, so tips
   * are 0
   */
  ages: Float64Array
  /** The Open Tree Taxonomy ID, or 0 for a node the taxonomy doesn't name */
  otts: Int32Array
  /**
   * The taxon's name, or an empty string for a node the taxonomy doesn't name
   */
  names: string[]
}
