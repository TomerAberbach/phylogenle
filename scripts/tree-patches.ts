import type { DatedTree } from './dated-tree.ts'

type Taxon = { ott: number; name: string }

// A change to the Dated tree for a taxon it lacks or labels as another, with
// the reason and, for an age, its source
export type TreePatch = { reason: string } &
  // Relabels the node of the OTT `replace`
  (
    | { replace: number; with: Taxon }
    // Adds a tip as the sister of the node of the OTT `sister`, splitting from
    // it `age` million years ago
    | { add: Taxon; sister: number; age: number }
  )

// Applies the patches and returns the tree renumbered, so every parent still
// comes before its children
export const patchTree = (
  tree: DatedTree,
  patches: readonly TreePatch[],
): DatedTree => {
  const parents = [...tree.parents]
  const ages = [...tree.ages]
  const otts = [...tree.otts]
  const names = [...tree.names]
  const findNode = (ott: number): number => {
    const node = otts.indexOf(ott)
    if (node === -1) {
      throw new Error(`The tree lacks OTT ${ott}`)
    }
    return node
  }

  const children: number[][] = parents.map(() => [])
  for (let node = 1; node < parents.length; node++) {
    children[parents[node]!]!.push(node)
  }
  for (const patch of patches) {
    if (`replace` in patch) {
      const node = findNode(patch.replace)
      otts[node] = patch.with.ott
      names[node] = patch.with.name
      continue
    }
    const sister = findNode(patch.sister)
    const parent = parents[sister]!
    if (!(ages[sister]! < patch.age && patch.age < ages[parent]!)) {
      throw new Error(
        `${patch.add.name} must split from OTT ${patch.sister} between ${ages[sister]} and ${ages[parent]} Mya`,
      )
    }
    const split = parents.length
    const tip = split + 1
    parents.push(parent, split)
    ages.push(patch.age, 0)
    otts.push(0, patch.add.ott)
    names.push(``, patch.add.name)
    children.push([sister, tip], [])
    const siblings = children[parent]!
    siblings[siblings.indexOf(sister)] = split
    parents[sister] = split
  }

  const order: number[] = []
  const stack = [0]
  while (stack.length > 0) {
    const node = stack.pop()!
    order.push(node)
    stack.push(...children[node]!.toReversed())
  }
  const renumbered = new Int32Array(parents.length)
  for (const [index, node] of order.entries()) {
    renumbered[node] = index
  }
  return {
    parents: Int32Array.from(order, node =>
      node === 0 ? -1 : renumbered[parents[node]!]!,
    ),
    ages: Float64Array.from(order, node => ages[node]!),
    otts: Int32Array.from(order, node => otts[node]!),
    names: order.map(node => names[node]!),
  }
}
