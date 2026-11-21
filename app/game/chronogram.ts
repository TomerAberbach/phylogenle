import type { GameTree } from './tree.ts'

/**
 * Builds the Chronogram of the Misses and the Answer from the Game
 * tree, keeping only the splits between them. A Guess that contains other
 * Guesses or the Answer, such as Mammals beside Lions, becomes a split at its
 * own age with a tip for the Guess, so every Guess is a tip
 */
export const buildChronogram = ({
  tree,
  missNodes,
  answerNode,
}: {
  tree: GameTree
  /**
   * Distinct nodes, other than the Answer's, in the order the player
   * guessed them
   */
  missNodes: number[]
  answerNode: number
}): Chronogram => {
  const tipsByNode = new Map<number, ChronogramNode>([
    [answerNode, { kind: `answer`, parent: -1 }],
  ])
  for (const [miss, node] of missNodes.entries()) {
    tipsByNode.set(node, { kind: `miss`, parent: -1, miss })
  }

  const tipChildren = findTipChildren(tree, tipsByNode.keys())
  // Every parent's index is below its children's, so ascending order lists
  // parents first
  const kept = [...new Set([...tipsByNode.keys(), ...tipChildren.keys()])]
    .filter(node => tipsByNode.has(node) || tipChildren.get(node)!.size >= 2)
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
    const tip = tipsByNode.get(node)
    if (!tip || tipChildren.has(node)) {
      attachments.set(node, chronogram.length)
      chronogram.push({ kind: `split`, parent, age: tree.ages[node]! })
    }
    if (tip) {
      chronogram.push({ ...tip, parent: attachments.get(node) ?? parent })
    }
  }
  return orderCanonically(chronogram)
}

/** The children through which each ancestor of a tip leads to tips */
const findTipChildren = (
  tree: GameTree,
  tipNodes: Iterable<number>,
): Map<number, Set<number>> => {
  const tipChildren = new Map<number, Set<number>>()
  for (const tipNode of tipNodes) {
    for (
      let child = tipNode, parent = tree.parents[tipNode]!;
      parent !== -1;
      child = parent, parent = tree.parents[parent]!
    ) {
      const children = tipChildren.get(parent)
      if (children) {
        children.add(child)
      } else {
        tipChildren.set(parent, new Set([child]))
      }
    }
  }
  return tipChildren
}

/**
 * Renumbers the nodes so their order depends only on the Guesses: each
 * split's children come in the order of the earliest Guess below them, with
 * the Answer's lineage last. Otherwise the order would follow the Game tree,
 * which would hint where the Answer is in it
 */
const orderCanonically = (chronogram: ChronogramNode[]): Chronogram => {
  const children = chronogram.map((): number[] => [])
  const earliestGuesses = chronogram.map(node =>
    node.kind === `miss` ? node.miss : Infinity,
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

export type Chronogram = ChronogramNode[]

/**
 * A node of the Chronogram. Nodes are listed with every parent before its
 * children, and the root's parent is -1. Every tip stands for a lineage that
 * reaches the present: a Miss, or the Answer, which shows once solved
 */
export type ChronogramNode =
  | { kind: `split`; parent: number; age: number }
  // The index of the Miss in the order the player made them
  | { kind: `miss`; parent: number; miss: number }
  | { kind: `answer`; parent: number }
