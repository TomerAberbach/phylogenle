/**
 * A tree whose nodes are indexed with every parent before its children. The
 * root's parent is -1
 */
type Tree = { parents: ArrayLike<number> }

/**
 * The Dated tree pruned to the Guess pool and every split between two of its
 * Clades
 */
export type GameTree = {
  parents: number[]
  /** Mya, rounded to 0.01 */
  ages: number[]
  /** The Open Tree Taxonomy ID, or 0 for a split no Clade in the pool names */
  otts: number[]
  /** The Clade's Display name, or an empty string for an unnamed split */
  names: string[]
}

export const computeDepths = (tree: Tree): Int32Array => {
  const depths = new Int32Array(tree.parents.length)
  for (let node = 1; node < tree.parents.length; node++) {
    depths[node] = depths[tree.parents[node]!]! + 1
  }
  return depths
}

/**
 * The most recent common ancestor of two nodes, which is one of them when it
 * contains the other
 */
export const findCommonAncestor = (
  tree: Tree,
  depths: Int32Array,
  first: number,
  second: number,
): number => {
  let [deep, shallow] =
    depths[first]! >= depths[second]! ? [first, second] : [second, first]
  while (depths[deep]! > depths[shallow]!) {
    deep = tree.parents[deep]!
  }
  while (deep !== shallow) {
    deep = tree.parents[deep]!
    shallow = tree.parents[shallow]!
  }
  return deep
}

/** Whether `ancestor` is `node` or contains it */
export const isAncestor = (
  tree: Tree,
  depths: Int32Array,
  ancestor: number,
  node: number,
): boolean => findCommonAncestor(tree, depths, ancestor, node) === ancestor

export const markParents = (tree: Tree): Uint8Array => {
  const hasChildren = new Uint8Array(tree.parents.length)
  for (let node = 1; node < tree.parents.length; node++) {
    hasChildren[tree.parents[node]!] = 1
  }
  return hasChildren
}

/** How many tips each node has at or below it */
export const countTips = (tree: Tree): Uint32Array => {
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

/** Each OTT's node, for the nodes that have one */
export const indexNodesByOtt = (
  otts: ArrayLike<number>,
): Map<number, number> => {
  const nodes = new Map<number, number>()
  for (let node = 0; node < otts.length; node++) {
    if (otts[node]) {
      nodes.set(otts[node]!, node)
    }
  }
  return nodes
}
