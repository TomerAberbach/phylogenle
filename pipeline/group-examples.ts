import type { GameTree } from '../app/game/tree.ts'

/**
 * Up to `EXAMPLE_COUNT` members of each named group that show its breadth, such
 * as primates, rodents, bats, and carnivorans for boreoeutherians. The group is
 * split into its deepest branches, and each branch gives its best-known group,
 * or its best-known species when it holds no group
 */
export const listGroupExamples = (
  tree: GameTree,
  { sitelinksOf, isSpecies }: Fame,
): [ott: number, examples: number[]][] => {
  const children = listChildren(tree)
  const namedCounts = countNamedClades(tree)
  const best = findBestKnownMembers(tree, { sitelinksOf, isSpecies })
  return tree.otts
    .map((ott, node): [number, number[]] => {
      if (!ott || children[node]!.length === 0) {
        return [ott, []]
      }
      const branches = splitIntoBranches(node, tree, children, namedCounts)
      return [ott, branches.map(branch => tree.otts[best[branch]!]!)]
    })
    .filter(([, examples]) => examples.length > 0)
}

/** How well known a Clade is, by OTT */
type Fame = {
  sitelinksOf: (ott: number) => number
  isSpecies: (ott: number) => boolean
}

/**
 * The group's deepest branches: its children, with the oldest branch split
 * into its own children until there are enough. A branch too small to show the
 * group's breadth, such as Amborella among flowering plants, is left out
 */
const splitIntoBranches = (
  node: number,
  tree: GameTree,
  children: number[][],
  namedCounts: Uint32Array,
): number[] => {
  const minimum = namedCounts[node]! * MIN_BRANCH_SHARE
  const bigEnoughChildren = (branch: number): number[] =>
    children[branch]!.filter(
      child => namedCounts[child]! > 0 && namedCounts[child]! >= minimum,
    )
  let branches = bigEnoughChildren(node)
  const unsplittable = new Set<number>()
  while (branches.length < EXAMPLE_COUNT) {
    const oldest = branches
      .filter(branch => !unsplittable.has(branch))
      .toSorted((first, second) => tree.ages[second]! - tree.ages[first]!)
      .at(0)
    if (oldest === undefined) {
      break
    }
    const split = bigEnoughChildren(oldest)
    if (split.length === 0) {
      unsplittable.add(oldest)
      continue
    }
    branches = [...branches.filter(branch => branch !== oldest), ...split]
  }
  return branches
    .toSorted((first, second) => namedCounts[second]! - namedCounts[first]!)
    .slice(0, EXAMPLE_COUNT)
}

/**
 * The best-known named Clade at or below each node, preferring a group to a
 * species, and either to a name that reads badly in a list, or -1 for a node
 * with none
 */
const findBestKnownMembers = (
  tree: GameTree,
  { sitelinksOf, isSpecies }: Fame,
): Int32Array => {
  const isBetter = (node: number, other: number): boolean => {
    if (other === -1) {
      return true
    }
    const tier = tierOf(node)
    const otherTier = tierOf(other)
    return tier === otherTier
      ? sitelinksOf(tree.otts[node]!) > sitelinksOf(tree.otts[other]!)
      : tier > otherTier
  }
  /**
   * A group reads best in a list of examples, then a species, then a name
   * that is itself a list or holds a scientific name, such as "Hedgehogs and
   * gymnures" or "Robin (Erithacus)"
   */
  const tierOf = (node: number): number =>
    /\band\b|\(/u.test(tree.names[node]!)
      ? 0
      : isSpecies(tree.otts[node]!)
        ? 1
        : 2
  const best = new Int32Array(tree.parents.length).fill(-1)
  // Children come after their parents, so each node sees its children's best
  for (let node = tree.parents.length - 1; node >= 0; node--) {
    if (tree.otts[node] && isBetter(node, best[node]!)) {
      best[node] = node
    }
    const parent = tree.parents[node]!
    if (
      parent !== -1 &&
      best[node] !== -1 &&
      isBetter(best[node]!, best[parent]!)
    ) {
      best[parent] = best[node]!
    }
  }
  return best
}

/** How many named Clades each node has at or below it */
const countNamedClades = (tree: GameTree): Uint32Array => {
  const counts = new Uint32Array(tree.parents.length)
  for (let node = tree.parents.length - 1; node >= 0; node--) {
    if (tree.otts[node]) {
      counts[node]! += 1
    }
    const parent = tree.parents[node]!
    if (parent !== -1) {
      counts[parent]! += counts[node]!
    }
  }
  return counts
}

const listChildren = (tree: GameTree): number[][] => {
  const children: number[][] = tree.parents.map(() => [])
  for (const [node, parent] of tree.parents.entries()) {
    if (parent !== -1) {
      children[parent]!.push(node)
    }
  }
  return children
}

/** The most examples a group gets */
const EXAMPLE_COUNT = 4

/** The smallest share of a group's named Clades a branch needs to give an example */
const MIN_BRANCH_SHARE = 0.01
