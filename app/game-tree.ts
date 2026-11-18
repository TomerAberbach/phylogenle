// The Dated tree pruned to the Guess pool and every split between two of its
// Clades. Nodes are indexed with every parent before its children, and the
// root's parent is -1
export type GameTree = {
  parents: number[]
  // Mya, rounded to 0.01
  ages: number[]
  // The Open Tree Taxonomy ID, or 0 for a split no Clade in the pool names
  otts: number[]
  // The Clade's display name, or an empty string for an unnamed split
  names: string[]
}

export const computeDepths = (tree: GameTree): Int32Array => {
  const depths = new Int32Array(tree.parents.length)
  for (let node = 1; node < tree.parents.length; node++) {
    depths[node] = depths[tree.parents[node]!]! + 1
  }
  return depths
}

// The most recent common ancestor of two nodes, which is one of them when it
// contains the other
export const findCommonAncestor = (
  tree: GameTree,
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
