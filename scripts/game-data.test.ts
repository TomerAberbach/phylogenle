import { expect, test } from 'vitest'
import { parseDatedTree } from './dated-tree.ts'
import { buildGameData } from './game-data.ts'
import type { Verdict } from './verdicts.ts'

const TREE = parseDatedTree(
  `(((Bubo_ott1:20,Strix_ott2:20)Strigiformes_ott3:40,Aquila_ott4:60)Telluraves_ott5:40,Erithacus_ott6:100)Aves_ott7;`,
)

const accept = (
  ott: number,
  displayName: string,
  fields: Partial<Verdict> = {},
): Verdict => ({
  ott,
  taxonName: `Taxon ${ott}`,
  accept: true,
  displayName,
  aliases: [],
  answer: false,
  reason: ``,
  ...fields,
})

test(`the game tree keeps accepted clades and the splits between them`, () => {
  const { tree } = buildGameData({
    tree: TREE,
    candidates: [],
    verdicts: [
      accept(3, `Owls`),
      accept(4, `Eagles`),
      { ...accept(6, ``), accept: false },
    ],
  })

  expect(tree).toStrictEqual({
    parents: [-1, 0, 0],
    ages: [60, 20, 0],
    otts: [0, 3, 4],
    names: [``, `Owls`, `Eagles`],
  })
})

test(`a display name two clades share gets each one's scientific name`, () => {
  const { tree } = buildGameData({
    tree: TREE,
    candidates: [],
    verdicts: [
      accept(6, `Robin`, { taxonName: `Erithacus` }),
      accept(2, `Robin`, { taxonName: `Strix` }),
    ],
  })

  expect(tree.names.filter(Boolean)).toStrictEqual([
    `Robin (Strix)`,
    `Robin (Erithacus)`,
  ])
})

test(`an alias two clades share, or that is a display name, is dropped`, () => {
  const { aliases } = buildGameData({
    tree: TREE,
    candidates: [],
    verdicts: [
      accept(3, `Owls`, { aliases: [`owl`, `raptor`, `Strigiformes`] }),
      accept(4, `Eagles`, { aliases: [`raptor`, `owls`] }),
    ],
  })

  expect(aliases).toStrictEqual([[3, [`owl`, `Strigiformes`]]])
})

test(`the answer pool is the accepted clades marked as answers`, () => {
  const { answers } = buildGameData({
    tree: TREE,
    candidates: [
      {
        ott: 3,
        item: `Q1`,
        names: [],
        taxonName: `Strigiformes`,
        rank: `order`,
        article: `Owl`,
        image: `Owl.jpg`,
        sitelinks: 0,
        age: 20,
        species: 2,
        lineage: [],
        sharedNames: [],
        intruders: 0,
      },
    ],
    verdicts: [accept(3, `Owls`, { answer: true }), accept(4, `Eagles`)],
  })

  expect(answers).toStrictEqual([{ ott: 3, image: `Owl.jpg` }])
})
