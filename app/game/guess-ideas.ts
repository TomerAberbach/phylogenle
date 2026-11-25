import { listChildren } from './tree.ts'
import type { GameTree } from './tree.ts'

/**
 * Returns a function that lists well-known Clades of a group for the player to
 * guess, outside every ruled-out Clade and not yet guessed. They come in turn
 * from the group's oldest branches, best known first, so they show its breadth
 */
export const createIdeaLister = (
  tree: GameTree,
  /** Each node's place among the best-known Clades, the best known first */
  fameRanks: ReadonlyMap<number, number>,
): ((options: {
  group: number
  ruledOut: ReadonlySet<number>
  guessed: ReadonlySet<number>
}) => number[]) => {
  const children = listChildren(tree)
  return ({ group, ruledOut, guessed }) => {
    const openChildren = (node: number): number[] =>
      children[node]!.filter(child => !ruledOut.has(child))
    const listDescendants = (node: number): number[] => {
      const descendants: number[] = []
      const pending = [node]
      while (pending.length > 0) {
        const descendant = pending.pop()!
        descendants.push(descendant)
        pending.push(...openChildren(descendant))
      }
      return descendants
    }
    const isCandidate = (node: number): boolean =>
      tree.otts[node] !== 0 && !guessed.has(node)

    // How many candidates each open node has at or below it. Children come
    // after their parent, so the reverse order counts them first
    const counts = new Map<number, number>()
    for (const node of listDescendants(group).toReversed()) {
      let count = isCandidate(node) ? 1 : 0
      for (const child of openChildren(node)) {
        count += counts.get(child)!
      }
      counts.set(node, count)
    }
    const minimum = counts.get(group)! * MIN_BRANCH_SHARE
    const bigEnoughChildren = (node: number): number[] =>
      openChildren(node).filter(child => {
        const count = counts.get(child)!
        return count > 0 && count >= minimum
      })
    let branches = bigEnoughChildren(group)
    const unsplittable = new Set<number>()
    while (branches.length < BRANCH_COUNT) {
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
      .toSorted((first, second) => counts.get(second)! - counts.get(first)!)
      .slice(0, BRANCH_COUNT)
      .flatMap(branch =>
        listDescendants(branch)
          .filter(isCandidate)
          .toSorted(
            (first, second) => fameRanks.get(first)! - fameRanks.get(second)!,
          )
          .map((node, turn) => ({ node, turn })),
      )
      .toSorted((first, second) => first.turn - second.turn)
      .slice(0, IDEA_COUNT)
      .map(({ node }) => node)
  }
}

/** The most Guess ideas to list */
const IDEA_COUNT = 12

/** The most branches of a group to take Guess ideas from */
const BRANCH_COUNT = 4

/**
 * The smallest share of a group's Clades a branch needs to give a Guess idea,
 * so a branch such as Amborella among flowering plants doesn't
 */
const MIN_BRANCH_SHARE = 0.01
