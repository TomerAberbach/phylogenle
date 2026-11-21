import type { DatedTree } from './dated-tree.ts'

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

/**
 * Reads a tree written in Newick, such as `(A_ott1:1,B_ott2:1)R_ott3;`, taking
 * each node's age from the branch lengths below it and its name and OTT from
 * its label
 */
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
        const [length, end] = readBranchLength(newick, index)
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

/** Reads the branch length after the colon at `colon` and returns it and where it ends */
const readBranchLength = (newick: string, colon: number): [number, number] => {
  const end = findLabelEnd(newick, colon + 1)
  const length = Number(newick.slice(colon + 1, end))
  if (!Number.isFinite(length)) {
    throw new SyntaxError(`Invalid branch length at ${colon}`)
  }
  return [length, end]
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

const findLabelEnd = (newick: string, start: number): number => {
  let end = start
  while (end < newick.length && !isLabelEnd(newick.codePointAt(end)!)) {
    end++
  }
  return end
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
