import { expect, test } from 'vitest'
import { induceSubtree } from './dated-tree.ts'
import { parseDatedTree } from './newick.ts'

const HOMININAE = `((Homo_sapiens_ott1:6,Pan_ott2:6)Hominini_ott3:2,Gorilla_ott4:8)Homininae_ott5;`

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
