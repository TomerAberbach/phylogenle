// A tree whose nodes are stored in arrays indexed by node, with every parent
// before its children. The root's parent is -1
export type DatedTree = {
  parents: Int32Array
  // Millions of years before the youngest tip
  ages: Float64Array
  // The Open Tree Taxonomy ID, or 0 for a node the taxonomy doesn't name
  otts: Int32Array
  // The taxon's name, or an empty string for a node the taxonomy doesn't name
  names: string[]
}

// Matches the labels of named nodes, such as `Homo sapiens ott770315`, read
// from `Homo_sapiens_ott770315`. Unnamed nodes have labels such as
// `mrcaott1ott2`, `mrcapoly`, and `mrcaimp`
const NAMED_LABEL = /^(?<name>.+)[ _]ott(?<ott>\d+)$/u

// Ages are rounded to this many millions of years. The file rounds each branch
// length, and the error summed from root to tip reaches about 0.001
const AGE_PRECISION = 0.01

const LABEL_END = new Set([`,`, `(`, `)`, `:`, `;`])

export const parseDatedTree = (newick: string): DatedTree => {
  const parents: number[] = []
  const lengths: number[] = []
  const labels: string[] = []
  const open: number[] = []
  const addNode = (): number => {
    parents.push(open.at(-1) ?? -1)
    lengths.push(0)
    labels.push(``)
    return parents.length - 1
  }

  // The node that a following label or length belongs to. -1 after `(` or
  // `,`, where the next node is a tip that hasn't been added yet
  let current = -1
  let index = 0
  while (index < newick.length && newick[index] !== `;`) {
    const char = newick[index]!
    switch (char) {
      case `(`:
        open.push(addNode())
        current = -1
        index++

        break
      case `,`:
      case `)`:
        if (current === -1) {
          addNode()
        }
        if (char === `)`) {
          const closed = open.pop()
          if (closed === undefined) {
            throw new Error(`Unmatched ) at ${index}`)
          }
          current = closed
        } else {
          current = -1
        }
        index++

        break
      case `:`: {
        if (current === -1) {
          current = addNode()
        }
        const end = findLabelEnd(newick, index + 1)
        const length = Number(newick.slice(index + 1, end))
        if (!Number.isFinite(length)) {
          throw new SyntaxError(`Invalid branch length at ${index}`)
        }
        lengths[current] = length
        index = end

        break
      }
      default:
        if (/\s/u.test(char)) {
          index++
        } else {
          if (current === -1) {
            current = addNode()
          }
          const [label, end] = readLabel(newick, index)
          labels[current] = label
          index = end
        }
    }
  }

  if (open.length > 0) {
    throw new Error(`${open.length} unclosed (`)
  }
  return toDatedTree(parents, lengths, labels)
}

const findLabelEnd = (newick: string, start: number): number => {
  let end = start
  while (end < newick.length && !LABEL_END.has(newick[end]!)) {
    end++
  }
  return end
}

// Reads a plain label, in which underscores stand for spaces, or a quoted one,
// in which underscores are literal and a doubled quote stands for a quote
const readLabel = (newick: string, start: number): [string, number] => {
  if (newick[start] !== `'`) {
    const end = findLabelEnd(newick, start)
    return [newick.slice(start, end).trim().replaceAll(`_`, ` `), end]
  }
  let label = ``
  let index = start + 1
  while (index < newick.length) {
    if (newick[index] === `'`) {
      if (newick[index + 1] !== `'`) {
        return [label, index + 1]
      }
      index++
    }
    label += newick[index]
    index++
  }
  throw new Error(`Unterminated quoted label at ${start}`)
}

const toDatedTree = (
  parents: number[],
  lengths: number[],
  labels: string[],
): DatedTree => {
  const depths = new Float64Array(parents.length)
  let maxDepth = 0
  for (const [node, parent] of parents.entries()) {
    depths[node] = parent === -1 ? 0 : depths[parent]! + lengths[node]!
    maxDepth = Math.max(maxDepth, depths[node])
  }

  const otts = new Int32Array(parents.length)
  const names = labels.map((label, node) => {
    const match = NAMED_LABEL.exec(label)
    if (!match?.groups) {
      return ``
    }
    otts[node] = Number(match.groups.ott)
    return match.groups.name!
  })

  return {
    parents: Int32Array.from(parents),
    ages: depths.map(
      depth => Math.round((maxDepth - depth) / AGE_PRECISION) * AGE_PRECISION,
    ),
    otts,
    names,
  }
}

// Keeps the nodes `keep` selects and every node where the lineages of two kept
// nodes meet, so the most recent common ancestor of any two kept nodes, and its
// age, stays in the tree. Every other node is collapsed into its parent
export const induceSubtree = (
  tree: DatedTree,
  keep: (node: number) => boolean,
): DatedTree => {
  const size = tree.parents.length
  const isKept = Uint8Array.from({ length: size }, (_, node) =>
    keep(node) ? 1 : 0,
  )
  // How many of each node's children have a kept node at or below them
  const keptBranches = new Uint32Array(size)
  for (let node = size - 1; node >= 0; node--) {
    if (isKept[node] || keptBranches[node]! > 0) {
      const parent = tree.parents[node]!
      if (parent !== -1) {
        keptBranches[parent]!++
      }
    }
  }

  // The nearest retained ancestor-or-self of each node, as a subtree index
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
