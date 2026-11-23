import type { GameTree } from '../app/game/tree.ts'

/**
 * Members of each named group that show its breadth, such as primates,
 * rodents, bats, and carnivorans for boreoeutherians. The group is split into
 * up to `EXAMPLE_COUNT` of its deepest branches. Each branch gives a few
 * members, best known first, for the Browse list, and so one unrelated to the
 * Answer can stand in for one that would give it away
 */
export const listGroupExamples = (
  tree: GameTree,
  fame: Fame,
): [ott: number, branches: number[][]][] => {
  const children = listChildren(tree)
  const namedCounts = countNamedClades(tree)
  return tree.otts
    .map((ott, node): [number, number[][]] => {
      if (!ott || children[node]!.length === 0) {
        return [ott, []]
      }
      const branches = splitIntoBranches(node, tree, children, namedCounts)
      return [
        ott,
        branches.map(branch =>
          rankMembers(branch, tree, children, fame).map(
            member => tree.otts[member]!,
          ),
        ),
      ]
    })
    .filter(([, branches]) => branches.length > 0)
}

/** How well known a Clade is, by OTT */
type Fame = {
  sitelinksOf: (ott: number) => number
  isSpecies: (ott: number) => boolean
  /** Whether the Clade's Display name is its scientific name */
  isScientific: (ott: number) => boolean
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
 * Up to `CANDIDATE_COUNT` named Clades at or below the branch, best known
 * first. A group reads best in a list of examples, then a species, then a
 * name that is itself a list or holds a scientific name, such as "Hedgehogs
 * and gymnures" or "Robin (Erithacus)", and last a scientific name, which a
 * player without a common name to go on can't place
 */
const rankMembers = (
  branch: number,
  tree: GameTree,
  children: number[][],
  { sitelinksOf, isSpecies, isScientific }: Fame,
): number[] => {
  const tierOf = (node: number): number => {
    const ott = tree.otts[node]!
    if (isScientific(ott)) {
      return 0
    }
    if (/\band\b|\(/u.test(tree.names[node]!)) {
      return 1
    }
    return isSpecies(ott) ? 2 : 3
  }
  const named: number[] = []
  const pending = [branch]
  while (pending.length > 0) {
    const node = pending.pop()!
    if (tree.otts[node]) {
      named.push(node)
    }
    pending.push(...children[node]!)
  }
  return named
    .toSorted(
      (first, second) =>
        tierOf(second) - tierOf(first) ||
        sitelinksOf(tree.otts[second]!) - sitelinksOf(tree.otts[first]!),
    )
    .slice(0, CANDIDATE_COUNT)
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

/**
 * How many members each branch offers: the Browse list shows them all, and a
 * Clue's examples skip those related to the Answer
 */
const CANDIDATE_COUNT = 8

/** The smallest share of a group's named Clades a branch needs to give an example */
const MIN_BRANCH_SHARE = 0.01
