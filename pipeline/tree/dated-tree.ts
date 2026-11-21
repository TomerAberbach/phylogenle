import { computeDepths, findCommonAncestor } from '../../app/game/tree.ts'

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

const OPEN = 40 // (
const CLOSE = 41 // )
const COMMA = 44 // ,
const COLON = 58 // :
const SEMICOLON = 59 // ;
const QUOTE = 39 // '

const isLabelEnd = (code: number): boolean =>
  code === COMMA ||
  code === OPEN ||
  code === CLOSE ||
  code === COLON ||
  code === SEMICOLON

const isWhitespace = (code: number): boolean =>
  code === 32 || (code >= 9 && code <= 13)

export const parseDatedTree = (newick: string): DatedTree => {
  const parents: number[] = []
  const lengths: number[] = []
  const labels: string[] = []
  // Labels written in quotes, in which underscores are literal
  const quoted: boolean[] = []
  const open: number[] = []
  const addNode = (): number => {
    parents.push(open.at(-1) ?? -1)
    lengths.push(0)
    labels.push(``)
    quoted.push(false)
    return parents.length - 1
  }

  // The node that a following label or length belongs to. -1 after `(` or
  // `,`, where the next node is a tip that hasn't been added yet
  let current = -1
  const currentNode = (): number => {
    if (current === -1) {
      current = addNode()
    }
    return current
  }

  let index = 0
  while (index < newick.length) {
    const code = newick.codePointAt(index)!
    if (code === SEMICOLON) {
      break
    }
    switch (code) {
      case OPEN:
        open.push(addNode())
        current = -1
        index++

        break
      case COMMA:
        currentNode()
        current = -1
        index++

        break
      case CLOSE: {
        currentNode()
        const closed = open.pop()
        if (closed === undefined) {
          throw new SyntaxError(`Unmatched ) at ${index}`)
        }
        current = closed
        index++

        break
      }
      case COLON: {
        const node = currentNode()
        const end = findLabelEnd(newick, index + 1)
        const length = Number(newick.slice(index + 1, end))
        if (!Number.isFinite(length)) {
          throw new SyntaxError(`Invalid branch length at ${index}`)
        }
        lengths[node] = length
        index = end

        break
      }
      default:
        if (isWhitespace(code)) {
          index++
        } else {
          const node = currentNode()
          const [label, end, isQuoted] = readLabel(newick, index)
          labels[node] = label
          quoted[node] = isQuoted
          index = end
        }
    }
  }
  if (open.length > 0) {
    throw new SyntaxError(`${open.length} unclosed (`)
  }

  return toDatedTree({ parents, lengths, labels, quoted })
}

const findLabelEnd = (newick: string, start: number): number => {
  let end = start
  while (end < newick.length && !isLabelEnd(newick.codePointAt(end)!)) {
    end++
  }
  return end
}

/**
 * Reads a label and returns it, where it ends, and whether it was quoted. In a
 * quoted label, a doubled quote stands for a quote
 */
const readLabel = (
  newick: string,
  start: number,
): [string, number, boolean] => {
  if (newick.codePointAt(start) !== QUOTE) {
    const end = findLabelEnd(newick, start)
    return [newick.slice(start, end).trim(), end, false]
  }
  let label = ``
  let index = start + 1
  while (index < newick.length) {
    if (newick.codePointAt(index) === QUOTE) {
      if (newick.codePointAt(index + 1) !== QUOTE) {
        return [label, index + 1, true]
      }
      index++
    }
    label += newick[index]
    index++
  }
  throw new SyntaxError(`Unterminated quoted label at ${start}`)
}

const toDatedTree = ({
  parents,
  lengths,
  labels,
  quoted,
}: {
  parents: number[]
  lengths: number[]
  labels: string[]
  quoted: boolean[]
}): DatedTree => {
  // Ages build up from the tips, so each node's age has the rounding of only
  // the branches below it. Every child comes after its parent
  const ages = new Float64Array(parents.length)
  for (let node = parents.length - 1; node > 0; node--) {
    const parent = parents[node]!
    const age = ages[node]! + lengths[node]!
    if (age > ages[parent]!) {
      ages[parent] = age
    }
  }

  // Replaced in place by each node's name, so the labels aren't held twice
  const names = labels
  const otts = new Int32Array(parents.length)
  for (let node = 0; node < names.length; node++) {
    const [name, ott] = readNamedLabel(names[node]!, quoted[node]!)
    names[node] = name
    otts[node] = ott
  }

  return { parents: Int32Array.from(parents), ages, otts, names }
}

/**
 * Reads the name and Open Tree Taxonomy ID from a label such as
 * `Homo_sapiens_ott770315`. Unnamed nodes have labels such as `mrcaott1ott2`,
 * `mrcapoly`, and `mrcaimp`, and read as an empty name and ID 0. Newick writes
 * spaces as underscores in plain labels
 */
const readNamedLabel = (label: string, isQuoted: boolean): [string, number] => {
  const separator = Math.max(
    label.lastIndexOf(`_ott`),
    label.lastIndexOf(` ott`),
  )
  if (separator <= 0) {
    return [``, 0]
  }
  const digits = label.slice(separator + 4)
  const ott = /^\d+$/u.test(digits) ? Number(digits) : 0
  if (ott === 0) {
    return [``, 0]
  }
  const name = label.slice(0, separator)
  return [isQuoted ? name : name.replaceAll(`_`, ` `), ott]
}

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
