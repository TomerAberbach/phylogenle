import { expect, test } from 'vitest'
import { parseDatedTree } from './dated-tree.ts'
import { buildGameData } from './game-data.ts'
import type { AcceptedVerdict } from './verdicts.ts'

const TREE = parseDatedTree(
  `(((Bubo_ott1:20,Strix_ott2:20)Strigiformes_ott3:40,Aquila_ott4:60)Telluraves_ott5:40,Erithacus_ott6:100)Aves_ott7;`,
)

const accept = (
  ott: number,
  displayName: string,
  fields: Partial<AcceptedVerdict> = {},
): AcceptedVerdict => ({
  ott,
  taxonName: `Taxon ${ott}`,
  names: [],
  accept: true,
  displayName,
  aliases: [],
  answer: false,
  audited: true,
  reason: ``,
  ...fields,
})

test(`the game tree keeps accepted clades and the splits between them`, () => {
  const { tree } = buildGameData({
    seed: 1,
    tree: TREE,
    candidates: [],
    verdicts: [
      accept(3, `Owls`),
      accept(4, `Eagles`),
      { ott: 6, taxonName: `Erithacus`, names: [], reason: ``, accept: false },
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
    seed: 1,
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
    seed: 1,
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
    seed: 1,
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
        examples: [],
      },
    ],
    verdicts: [accept(3, `Owls`, { answer: true }), accept(4, `Eagles`)],
  })

  expect(answers).toStrictEqual([
    { ott: 3, photo: { file: `Owl.jpg`, member: null } },
  ])
})

test(`an answer without a photo shows its best-known member's`, () => {
  const photographed = (ott: number, image: string, sitelinks: number) => ({
    ott,
    item: `Q${ott}`,
    names: [],
    taxonName: `Taxon ${ott}`,
    rank: ``,
    article: ``,
    image,
    sitelinks,
    age: 0,
    species: 1,
    lineage: [],
    sharedNames: [],
    intruders: 0,
    examples: [],
  })

  const { answers } = buildGameData({
    seed: 1,
    tree: TREE,
    candidates: [
      photographed(1, `Eagle-owl.jpg`, 10),
      photographed(2, `Tawny owl.jpg`, 50),
    ],
    verdicts: [
      accept(3, `Owls`, { answer: true }),
      accept(1, `Eagle-owls`),
      accept(2, `Wood owls`),
    ],
  })

  expect(answers).toStrictEqual([
    { ott: 3, photo: { file: `Tawny owl.jpg`, member: `Wood owls` } },
  ])
})

test(`an answer whose pooled members lack photos shows another member's`, () => {
  const { answers } = buildGameData({
    seed: 1,
    tree: TREE,
    candidates: [
      {
        ott: 1,
        item: `Q1`,
        names: [`Eagle-owls`],
        taxonName: `Bubo`,
        rank: ``,
        article: ``,
        image: `Eagle-owl.jpg`,
        sitelinks: 0,
        age: 0,
        species: 1,
        lineage: [],
        sharedNames: [],
        intruders: 0,
        examples: [],
      },
    ],
    verdicts: [accept(3, `Owls`, { answer: true })],
  })

  expect(answers).toStrictEqual([
    { ott: 3, photo: { file: `Eagle-owl.jpg`, member: `Eagle-owls` } },
  ])
})

test(`an alias that a shared display name also uses is dropped`, () => {
  const { aliases } = buildGameData({
    seed: 1,
    tree: TREE,
    candidates: [],
    verdicts: [
      accept(6, `Robin`, { taxonName: `Erithacus` }),
      accept(2, `Robin`, { taxonName: `Strix`, aliases: [`robin`, `Strix`] }),
    ],
  })

  expect(aliases).toStrictEqual([[2, [`Strix`]]])
})

test(`the schedule keeps the previous answers in order, adds new ones after, and keeps the pass seed`, () => {
  const verdicts = [1, 2, 3, 4, 6].map(ott =>
    accept(ott, `Clade ${ott}`, { answer: true }),
  )

  const { answers, passSeed } = buildGameData({
    seed: 1,
    tree: TREE,
    candidates: [],
    verdicts,
    previous: {
      answers: [4, 99, 1].map(ott => ({ ott, photo: null })),
      passSeed: 7,
    },
  })

  const schedule = answers.map(({ ott }) => ott)
  expect(schedule.slice(0, 2)).toStrictEqual([4, 1])
  expect(new Set(schedule.slice(2))).toStrictEqual(new Set([2, 3, 6]))
  expect(passSeed).toBe(7)
})

test(`of namesakes where one contains the other, only the best known stays`, () => {
  const candidate = (ott: number, sitelinks: number) => ({
    ott,
    item: `Q${ott}`,
    names: [],
    taxonName: `Taxon ${ott}`,
    rank: ``,
    article: ``,
    image: ``,
    sitelinks,
    age: 0,
    species: 1,
    lineage: [],
    sharedNames: [],
    intruders: 0,
    examples: [],
  })

  const { tree } = buildGameData({
    seed: 1,
    tree: TREE,
    candidates: [candidate(3, 10), candidate(1, 20), candidate(4, 5)],
    verdicts: [accept(3, `Owls`), accept(1, `Owls`), accept(4, `Owls`)],
  })

  expect(tree.names.filter(Boolean)).toStrictEqual([
    `Owls (Taxon 1)`,
    `Owls (Taxon 4)`,
  ])
})
