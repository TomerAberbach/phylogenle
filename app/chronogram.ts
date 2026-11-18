import type { GameTree } from './game-tree.ts'

// A node of the Chronogram. Nodes are listed with every parent before its
// children, and the root's parent is -1. Every leaf stands for a lineage that
// reaches the present: a Guess, or the hidden Answer
export type ChronogramNode =
  | { kind: `split`; parent: number; age: number }
  // The index of the Guess in the order the player made them
  | { kind: `guess`; parent: number; guess: number }
  | { kind: `answer`; parent: number }

export type Chronogram = ChronogramNode[]

// Builds the Chronogram of the Guesses and the Answer from the game tree,
// keeping only the splits between them. A Guess that contains other Guesses or
// the Answer, such as Mammals beside Lions, becomes a split at its own age with
// a leaf for the Guess, so every Guess is a leaf. A Guess of the Answer's own
// node stands in for the Answer's leaf
export const buildChronogram = ({
  tree,
  depths,
  guessNodes,
  answerNode,
}: {
  tree: GameTree
  depths: Int32Array
  // Distinct nodes, in the order the player guessed them
  guessNodes: number[]
  answerNode: number
}): Chronogram => {
  const leavesByNode = new Map<number, ChronogramNode>()
  for (const [guess, node] of guessNodes.entries()) {
    leavesByNode.set(node, { kind: `guess`, parent: -1, guess })
  }
  if (!leavesByNode.has(answerNode)) {
    leavesByNode.set(answerNode, { kind: `answer`, parent: -1 })
  }

  // The children through which each ancestor of a member leads to members
  const memberChildren = new Map<number, Set<number>>()
  for (const member of leavesByNode.keys()) {
    for (
      let child = member, parent = tree.parents[member]!;
      parent !== -1;
      child = parent, parent = tree.parents[parent]!
    ) {
      const children = memberChildren.get(parent)
      if (children) {
        children.add(child)
      } else {
        memberChildren.set(parent, new Set([child]))
      }
    }
  }
  const isKept = (node: number) =>
    leavesByNode.has(node) || (memberChildren.get(node)?.size ?? 0) >= 2
  const kept = [...new Set([...leavesByNode.keys(), ...memberChildren.keys()])]
    .filter(isKept)
    .sort((first, second) => depths[first]! - depths[second]!)

  const chronogram: ChronogramNode[] = []
  // The Chronogram node that each kept node's descendants attach to
  const attachments = new Map<number, number>()
  for (const node of kept) {
    let ancestor = tree.parents[node]!
    while (ancestor !== -1 && !attachments.has(ancestor)) {
      ancestor = tree.parents[ancestor]!
    }
    const parent = ancestor === -1 ? -1 : attachments.get(ancestor)!
    const leaf = leavesByNode.get(node)
    const hasKeptDescendants = memberChildren.has(node)
    if (!leaf) {
      attachments.set(node, chronogram.length)
      chronogram.push({ kind: `split`, parent, age: tree.ages[node]! })
    } else if (hasKeptDescendants) {
      const split = chronogram.length
      attachments.set(node, split)
      chronogram.push(
        { kind: `split`, parent, age: tree.ages[node]! },
        { ...leaf, parent: split },
      )
    } else {
      chronogram.push({ ...leaf, parent })
    }
  }
  return chronogram
}
