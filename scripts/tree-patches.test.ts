import { expect, test } from 'vitest'
import { parseDatedTree } from './dated-tree.ts'
import { patchTree } from './tree-patches.ts'

const TREE = parseDatedTree(
  `((Canis_lupus_ott1:1,Canis_latrans_ott2:1)Canis_ott3:9,Strigops_greyii_ott4:10)Root_ott5;`,
)

const DOG = { ott: 6, name: `Canis lupus familiaris` }

const readNode = (
  tree: ReturnType<typeof patchTree>,
  name: string,
): { parent: string; parentAge: number } => {
  const node = tree.names.indexOf(name)
  const parent = tree.parents[node]!
  return {
    parent: tree.names[parent]!,
    parentAge: tree.ages[parent]!,
  }
}

test(`a replaced node takes the new OTT and name`, () => {
  const kakapo = { ott: 7, name: `Strigops habroptila` }

  const tree = patchTree(TREE, [{ replace: 4, with: kakapo, reason: `test` }])

  expect(tree.otts[tree.names.indexOf(kakapo.name)]).toBe(kakapo.ott)
})

test(`an added tip splits from its sister at its age`, () => {
  const tree = patchTree(TREE, [
    { add: DOG, sister: 1, age: 0.03, reason: `test` },
  ])

  expect(readNode(tree, DOG.name)).toStrictEqual({
    parent: ``,
    parentAge: 0.03,
  })
  expect(readNode(tree, `Canis lupus`)).toStrictEqual({
    parent: ``,
    parentAge: 0.03,
  })
})

test(`a patched tree keeps every parent before its children`, () => {
  const tree = patchTree(TREE, [
    { add: DOG, sister: 1, age: 0.03, reason: `test` },
  ])

  expect(
    tree.parents.every((parent, node) => node === 0 || parent < node),
  ).toBe(true)
})

test.each([
  { case: `younger than its sister`, sister: 3, age: 0.5 },
  { case: `older than its sister's parent`, sister: 1, age: 2 },
])(`an added tip whose age is $case is refused`, ({ sister, age }) => {
  expect(() =>
    patchTree(TREE, [{ add: DOG, sister, age, reason: `test` }]),
  ).toThrow(`must split`)
})

test(`a patch for an OTT the tree lacks is refused`, () => {
  expect(() =>
    patchTree(TREE, [{ replace: 99, with: DOG, reason: `test` }]),
  ).toThrow(`lacks OTT 99`)
})
