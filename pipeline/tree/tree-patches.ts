import type { DatedTree } from './dated-tree.ts'

/**
 * Applies the patches and returns the tree renumbered, so every parent still
 * comes before its children
 */
export const patchTree = (
  tree: DatedTree,
  patches: readonly TreePatch[],
): DatedTree => {
  if (patches.length === 0) {
    return tree
  }
  const size = tree.parents.length
  const capacity = size + 2 * patches.length
  const { parents, ages, otts, names } = copyWithCapacity(tree, capacity)
  const children = linkChildren(parents, size, capacity)
  const nodesByOtt = indexPatchedNodes(tree.otts, patches)
  const findNode = (ott: number): number => {
    const node = nodesByOtt.get(ott)
    if (node === undefined) {
      throw new Error(`The tree lacks OTT ${ott}`)
    }
    return node
  }
  const label = (node: number, { ott, name }: Taxon): void => {
    otts[node] = ott
    names[node] = name
    const labeled = nodesByOtt.get(ott)
    if (labeled === undefined || node < labeled) {
      nodesByOtt.set(ott, node)
    }
  }

  let nodeCount = size
  for (const patch of patches) {
    if (`replace` in patch) {
      const node = findNode(patch.replace)
      nodesByOtt.delete(patch.replace)
      label(node, patch.with)
      continue
    }
    const sister = findNode(patch.sister)
    const parent = parents[sister]!
    if (!(ages[sister]! < patch.age && patch.age < ages[parent]!)) {
      throw new Error(
        `${patch.add.name} must split from OTT ${patch.sister} between ${ages[sister]} and ${ages[parent]} Mya`,
      )
    }
    const split = nodeCount
    const tip = split + 1
    nodeCount += 2
    parents[split] = parent
    ages[split] = patch.age
    names[split] = ``
    parents[tip] = split
    label(tip, patch.add)
    parents[sister] = split
    insertSplit(children, { parent, sister, split, tip })
  }

  return renumberInPreorder({ parents, ages, otts, names }, children, nodeCount)
}

/** The tree's columns copied into arrays with room for `capacity` nodes */
const copyWithCapacity = (tree: DatedTree, capacity: number): DatedTree => {
  const parents = new Int32Array(capacity)
  parents.set(tree.parents)
  const ages = new Float64Array(capacity)
  ages.set(tree.ages)
  const otts = new Int32Array(capacity)
  otts.set(tree.otts)
  return { parents, ages, otts, names: [...tree.names] }
}

/**
 * Each node's children in index order, sized for `capacity` nodes, so nodes can
 * be added
 */
const linkChildren = (
  parents: Int32Array,
  size: number,
  capacity: number,
): Children => {
  const firstChildren = new Int32Array(capacity).fill(-1)
  const nextSiblings = new Int32Array(capacity).fill(-1)
  for (let node = size - 1; node > 0; node--) {
    const parent = parents[node]!
    nextSiblings[node] = firstChildren[parent]!
    firstChildren[parent] = node
  }
  return { firstChildren, nextSiblings }
}

/** The first node of each OTT that a patch replaces or adds a sister to */
const indexPatchedNodes = (
  otts: Int32Array,
  patches: readonly TreePatch[],
): Map<number, number> => {
  const wanted = new Set(
    patches.map(patch => (`replace` in patch ? patch.replace : patch.sister)),
  )
  const nodes = new Map<number, number>()
  for (let node = 0; node < otts.length; node++) {
    const ott = otts[node]!
    if (wanted.has(ott) && !nodes.has(ott)) {
      nodes.set(ott, node)
    }
  }
  return nodes
}

/**
 * Puts the split in the sister's place among its parent's children, with the
 * sister and then the tip as the split's children
 */
const insertSplit = (
  { firstChildren, nextSiblings }: Children,
  {
    parent,
    sister,
    split,
    tip,
  }: { parent: number; sister: number; split: number; tip: number },
): void => {
  nextSiblings[split] = nextSiblings[sister]!
  if (firstChildren[parent] === sister) {
    firstChildren[parent] = split
  } else {
    let previous = firstChildren[parent]!
    while (nextSiblings[previous] !== sister) {
      previous = nextSiblings[previous]!
    }
    nextSiblings[previous] = split
  }
  firstChildren[split] = sister
  nextSiblings[sister] = tip
}

/**
 * The tree's first `nodeCount` nodes renumbered depth-first from the root, so
 * every parent comes before its children
 */
const renumberInPreorder = (
  { parents, ages, otts, names }: DatedTree,
  children: Children,
  nodeCount: number,
): DatedTree => {
  const order = listPreorder(parents, children, nodeCount)
  const patched: DatedTree = {
    parents: new Int32Array(nodeCount),
    ages: new Float64Array(nodeCount),
    otts: new Int32Array(nodeCount),
    names: Array.from<string>({ length: nodeCount }),
  }
  const renumbered = new Int32Array(nodeCount)
  for (let index = 0; index < nodeCount; index++) {
    const node = order[index]!
    renumbered[node] = index
    patched.parents[index] = index === 0 ? -1 : renumbered[parents[node]!]!
    patched.ages[index] = ages[node]!
    patched.otts[index] = otts[node]!
    patched.names[index] = names[node]!
  }
  return patched
}

/** The nodes depth-first from the root, each node's children in list order */
const listPreorder = (
  parents: Int32Array,
  { firstChildren, nextSiblings }: Children,
  nodeCount: number,
): Int32Array => {
  const order = new Int32Array(nodeCount)
  let node = 0
  for (let index = 0; index < nodeCount; index++) {
    order[index] = node
    if (firstChildren[node] !== -1) {
      node = firstChildren[node]!
      continue
    }
    while (node !== 0 && nextSiblings[node] === -1) {
      node = parents[node]!
    }
    node = nextSiblings[node]!
  }
  return order
}

/**
 * A change to the Dated tree for a taxon it lacks or labels as another, with
 * the reason and, for an age, its source
 */
export type TreePatch = { reason: string } &
  // Relabels the node of the OTT `replace`
  (
    | { replace: number; with: Taxon }
    // Adds a tip as the sister of the node of the OTT `sister`, splitting from
    // it `age` Mya
    | { add: Taxon; sister: number; age: number }
  )

type Taxon = { ott: number; name: string }

/**
 * Each node's children as a linked list: its first child, and each child's
 * next sibling, or -1 for none
 */
type Children = { firstChildren: Int32Array; nextSiblings: Int32Array }
