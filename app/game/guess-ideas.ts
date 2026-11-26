import { createHash } from 'node:crypto'
import { listChildren, ROOT } from './tree.ts'
import type { GameTree } from './tree.ts'

/**
 * Returns a function that shortlists well-known Clades of a group for the
 * player to guess, outside every ruled-out Clade and not yet guessed. They
 * take turns among the group's oldest branches, best known first, so they show
 * its breadth. The whole tree's start with its top Clades, such as bacteria,
 * and also come from its big groups, such as animals, which its branches leave
 * out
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
    const splitClades: number[] = []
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
      splitClades.push(oldest)
      branches = [...branches.filter(branch => branch !== oldest), ...split]
    }
    /** The nearest named Clades below a node */
    const listTopClades = (node: number): number[] =>
      openChildren(node).flatMap(child =>
        tree.otts[child] ? child : listTopClades(child),
      )
    const listBestKnown = (nodes: number[]): number[] =>
      nodes
        .filter(isCandidate)
        .toSorted(
          (first, second) => fameRanks.get(first)! - fameRanks.get(second)!,
        )
        .slice(0, SHORTLIST_COUNT)
    const ranked = branches
      .toSorted((first, second) => counts.get(second)! - counts.get(first)!)
      .slice(0, BRANCH_COUNT)
      .map(branch => listBestKnown(listDescendants(branch)))
    const inTurn = [
      ...(group === ROOT ? [listBestKnown(splitClades)] : []),
      ...ranked,
    ]
      .flatMap(clades => clades.map((node, turn) => ({ node, turn })))
      .toSorted((first, second) => first.turn - second.turn)
      .map(({ node }) => node)
    const topClades = group === ROOT ? listBestKnown(listTopClades(group)) : []
    return [...new Set([...topClades, ...inTurn])].slice(0, SHORTLIST_COUNT)
  }
}

/**
 * Draws the Guess ideas to show from a shortlist, as if at random, since
 * showing its best would make choosing the first each time a strategy. The
 * same Guesses draw the same ideas, so a reload keeps them, and the Answer
 * plays no part
 */
export const drawIdeas = ({
  shortlist,
  otts,
  guessOtts,
}: {
  /** The nodes to draw from */
  shortlist: number[]
  /** Each node's OTT */
  otts: GameTree[`otts`]
  guessOtts: readonly number[]
}): number[] =>
  shortlist
    .map(node => ({ node, key: hash([...guessOtts, otts[node]!].join(` `)) }))
    .toSorted((first, second) => first.key.localeCompare(second.key))
    .slice(0, IDEA_COUNT)
    .map(({ node }) => node)

const hash = (text: string): string =>
  createHash(`sha256`).update(text).digest(`hex`)

/** The most Clades to shortlist */
const SHORTLIST_COUNT = 12

/** The most Guess ideas to show */
export const IDEA_COUNT = 3

/** The fewest members of a group to show as Guess ideas */
export const MIN_MEMBER_IDEAS = 3

/** The fewest bigger groups to show as Guess ideas */
export const MIN_BIGGER_IDEAS = 2

/** The most branches of a group to take Guess ideas from */
const BRANCH_COUNT = 4

/**
 * The smallest share of a group's Clades a branch needs to give a Guess idea,
 * so a branch such as Amborella among flowering plants doesn't
 */
const MIN_BRANCH_SHARE = 0.01
