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

// Matches the labels of named nodes, such as `Homo_sapiens_ott770315`.
// Unnamed nodes have labels such as `mrcaott1ott2`, `mrcapoly`, and `mrcaimp`
const NAMED_LABEL = /^(?<name>.+)_ott(?<ott>\d+)$/u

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
        current = char === `)` ? open.pop()! : -1
        index++

        break
      case `:`: {
        if (current === -1) {
          current = addNode()
        }
        const end = findLabelEnd(newick, index + 1)
        lengths[current] = Number(newick.slice(index + 1, end))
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

  return toDatedTree(parents, lengths, labels)
}

const findLabelEnd = (newick: string, start: number): number => {
  let end = start
  while (end < newick.length && !LABEL_END.has(newick[end]!)) {
    end++
  }
  return end
}

// Reads a plain label or a quoted one, in which a doubled quote stands for a
// quote
const readLabel = (newick: string, start: number): [string, number] => {
  if (newick[start] !== `'`) {
    const end = findLabelEnd(newick, start)
    return [newick.slice(start, end).trim(), end]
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
    // Newick uses underscores for spaces
    return match.groups.name!.replaceAll(`_`, ` `)
  })

  return {
    parents: Int32Array.from(parents),
    ages: depths.map(depth => maxDepth - depth),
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
  // How many of each node's children have a kept node at or below them
  const keptBranches = new Uint32Array(size)
  for (let node = size - 1; node >= 0; node--) {
    if (keep(node) || keptBranches[node]! > 0) {
      const parent = tree.parents[node]!
      if (parent !== -1) {
        keptBranches[parent]!++
      }
    }
  }

  // The index of each retained node in the subtree, and -1 for the rest
  const newIndex = new Int32Array(size).fill(-1)
  // The nearest retained ancestor-or-self of each node, as a subtree index
  const nearest = new Int32Array(size).fill(-1)
  const kept: number[] = []
  const parents: number[] = []
  for (let node = 0; node < size; node++) {
    const parent = tree.parents[node]!
    const inherited = parent === -1 ? -1 : nearest[parent]!
    if (keep(node) || keptBranches[node]! >= 2) {
      newIndex[node] = kept.length
      kept.push(node)
      parents.push(inherited)
      nearest[node] = newIndex[node]!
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
