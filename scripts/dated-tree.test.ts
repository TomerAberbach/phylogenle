import { expect, test } from 'vitest'
import { induceSubtree, parseDatedTree } from './dated-tree.ts'

const HOMININAE = `((Homo_sapiens_ott1:6,Pan_ott2:6)Hominini_ott3:2,Gorilla_ott4:8)Homininae_ott5;`

test(`a node's age is the time from it to the present`, () => {
  const tree = parseDatedTree(HOMININAE)

  expect(tree.names).toStrictEqual([
    `Homininae`,
    `Hominini`,
    `Homo sapiens`,
    `Pan`,
    `Gorilla`,
  ])
  expect([...tree.ages]).toStrictEqual([8, 6, 0, 0, 0])
})

test(`a node whose branches differ in length takes the age of the longest`, () => {
  // Rounded branch lengths leave sister lineages slightly unequal
  const tree = parseDatedTree(`(A_ott1:1,B_ott2:1.0000001)R_ott3;`)

  expect([...tree.ages]).toStrictEqual([1.0000001, 0, 0])
})

test.each([
  { newick: `(A_ott1:1))B_ott2;`, error: `Unmatched ) at 10` },
  { newick: `((A_ott1:1,B_ott2:1)C_ott3;`, error: `1 unclosed (` },
  {
    newick: `(A_ott1:1x,B_ott2:1)R_ott3;`,
    error: `Invalid branch length at 7`,
  },
])(`parsing $newick fails with "$error"`, ({ newick, error }) => {
  expect(() => parseDatedTree(newick)).toThrow(error)
})

test(`each node's parent comes before it`, () => {
  const tree = parseDatedTree(HOMININAE)

  expect([...tree.parents]).toStrictEqual([-1, 0, 1, 1, 0])
})

test.each([
  { label: `Homo_sapiens_ott770315`, name: `Homo sapiens`, ott: 770_315 },
  { label: `mrcaott1ott2`, name: ``, ott: 0 },
  { label: `mrcapoly`, name: ``, ott: 0 },
  { label: `mrcaimp`, name: ``, ott: 0 },
  { label: `'Homo sapiens_ott770315'`, name: `Homo sapiens`, ott: 770_315 },
  { label: `'Snake_eater_ott7'`, name: `Snake_eater`, ott: 7 },
  { label: ``, name: ``, ott: 0 },
])(
  `a node labeled "$label" has name "$name" and ID $ott`,
  ({ label, name, ott }) => {
    const tree = parseDatedTree(`(${label}:1,Other_ott9:1)Root_ott8;`)

    expect(tree.names[1]).toBe(name)
    expect(tree.otts[1]).toBe(ott)
  },
)

test(`a quoted label keeps its doubled quotes as one quote`, () => {
  const tree = parseDatedTree(
    `('Bird''s nest fern_ott5':1,Other_ott9:1)Root_ott8;`,
  )

  expect(tree.names[1]).toBe(`Bird's nest fern`)
})

test(`a tip with no label or length is still a node`, () => {
  const tree = parseDatedTree(`(,A_ott1:1)Root_ott2;`)

  expect([...tree.parents]).toStrictEqual([-1, 0, 0])
})

test(`the subtree keeps the split where two kept lineages meet`, () => {
  // Pan and Gorilla meet at Homininae, while Hominini only passes Pan through
  const tree = parseDatedTree(HOMININAE)

  const subtree = induceSubtree(tree, node =>
    [`Pan`, `Gorilla`].includes(tree.names[node]!),
  )

  expect(subtree.names).toStrictEqual([`Homininae`, `Pan`, `Gorilla`])
  expect([...subtree.parents]).toStrictEqual([-1, 0, 0])
  expect([...subtree.ages]).toStrictEqual([8, 0, 0])
})

test(`the subtree keeps an unnamed split where two kept lineages meet`, () => {
  const tree = parseDatedTree(
    `((A_ott1:1,B_ott2:1)mrcaott1ott2:2,C_ott3:3)R_ott4;`,
  )

  const subtree = induceSubtree(tree, node =>
    [`A`, `B`].includes(tree.names[node]!),
  )

  expect(subtree.names).toStrictEqual([``, `A`, `B`])
  expect(subtree.ages[0]).toBe(1)
})

test(`a kept node stays under a kept ancestor with no other kept branch`, () => {
  const tree = parseDatedTree(HOMININAE)

  const subtree = induceSubtree(tree, node =>
    [`Homininae`, `Homo sapiens`].includes(tree.names[node]!),
  )

  expect(subtree.names).toStrictEqual([`Homininae`, `Homo sapiens`])
  expect([...subtree.parents]).toStrictEqual([-1, 0])
})

test(`a split named by its label takes that taxon's ID, without a name`, () => {
  const tree = parseDatedTree(
    `((A_ott1:1,B_ott2:1)mrcaott1ott2:2,C_ott3:3)R_ott4;`,
    new Map([[`mrcaott1ott2`, 9]]),
  )

  expect([tree.names[1], tree.otts[1]]).toStrictEqual([``, 9])
})
