import type { GameTree } from './game-tree.ts'

// A node of the Chronogram. Nodes are listed with every parent before its
// children, and the root's parent is -1. Every leaf stands for a lineage that
// reaches the present: a missed Guess, or the Answer, which shows once solved
export type ChronogramNode =
  | { kind: `split`; parent: number; age: number }
  // The index of the missed Guess in the order the player made them
  | { kind: `guess`; parent: number; guess: number }
  | { kind: `answer`; parent: number }

export type Chronogram = ChronogramNode[]

// Builds the Chronogram of the missed Guesses and the Answer from the Game
// tree, keeping only the splits between them. A Guess that contains other
// Guesses or the Answer, such as Mammals beside Lions, becomes a split at its
// own age with a leaf for the Guess, so every Guess is a leaf
export const buildChronogram = ({
  tree,
  missNodes,
  answerNode,
}: {
  tree: GameTree
  // Distinct nodes, other than the Answer's, in the order the player
  // guessed them
  missNodes: number[]
  answerNode: number
}): Chronogram => {
  const leavesByNode = new Map<number, ChronogramNode>([
    [answerNode, { kind: `answer`, parent: -1 }],
  ])
  for (const [guess, node] of missNodes.entries()) {
    leavesByNode.set(node, { kind: `guess`, parent: -1, guess })
  }

  // The children through which each ancestor of a leaf leads to leaves
  const leafChildren = new Map<number, Set<number>>()
  for (const leafNode of leavesByNode.keys()) {
    for (
      let child = leafNode, parent = tree.parents[leafNode]!;
      parent !== -1;
      child = parent, parent = tree.parents[parent]!
    ) {
      const children = leafChildren.get(parent)
      if (children) {
        children.add(child)
      } else {
        leafChildren.set(parent, new Set([child]))
      }
    }
  }
  // Every parent's index is below its children's, so ascending order lists
  // parents first
  const kept = [...new Set([...leavesByNode.keys(), ...leafChildren.keys()])]
    .filter(node => leavesByNode.has(node) || leafChildren.get(node)!.size >= 2)
    .sort((first, second) => first - second)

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
    if (!leaf || leafChildren.has(node)) {
      attachments.set(node, chronogram.length)
      chronogram.push({ kind: `split`, parent, age: tree.ages[node]! })
    }
    if (leaf) {
      chronogram.push({ ...leaf, parent: attachments.get(node) ?? parent })
    }
  }
  return orderCanonically(chronogram)
}

// Renumbers the nodes so their order depends only on the Guesses: each
// split's children come in the order of the earliest Guess below them, with
// the Answer's lineage last. Otherwise the order would follow the Game tree,
// which would hint where the Answer sits in it
const orderCanonically = (chronogram: ChronogramNode[]): Chronogram => {
  const children = chronogram.map((): number[] => [])
  const earliestGuesses = chronogram.map(node =>
    node.kind === `guess` ? node.guess : Infinity,
  )
  const leadsToAnswer = chronogram.map(({ kind }) => kind === `answer`)
  for (let node = chronogram.length - 1; node > 0; node--) {
    const { parent } = chronogram[node]!
    children[parent]!.push(node)
    earliestGuesses[parent] = Math.min(
      earliestGuesses[parent]!,
      earliestGuesses[node]!,
    )
    leadsToAnswer[parent] ||= leadsToAnswer[node]!
  }
  const ordered: ChronogramNode[] = []
  const visit = (node: number, parent: number): void => {
    const index = ordered.length
    ordered.push({ ...chronogram[node]!, parent })
    for (const child of children[node]!.toSorted(
      (first, second) =>
        Number(leadsToAnswer[first]) - Number(leadsToAnswer[second]) ||
        earliestGuesses[first]! - earliestGuesses[second]!,
    )) {
      visit(child, index)
    }
  }
  visit(0, -1)
  return ordered
}
