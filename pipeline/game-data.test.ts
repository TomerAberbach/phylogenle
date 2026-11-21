import { expect, test } from 'vitest'
import { buildGameData } from './game-data.ts'
import type { AcceptedVerdict } from './names/verdicts.ts'
import { parseDatedTree } from './tree/newick.ts'

const TREE = parseDatedTree(
  `(((Bubo_ott1:20,Strix_ott2:20)Strigiformes_ott3:40,Aquila_ott4:60)Telluraves_ott5:40,Erithacus_ott6:100)Aves_ott7;`,
)

/** Shuffles nothing, so tests can state the order */
const SCHEDULING = { keepThrough: 0, randomInt: (max: number) => max - 1 }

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
    ...SCHEDULING,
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
    ...SCHEDULING,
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
    ...SCHEDULING,
    tree: TREE,
    candidates: [],
    verdicts: [
      accept(3, `Owls`, { aliases: [`Owl`, `Raptor`, `Strigiformes`] }),
      accept(4, `Eagles`, { aliases: [`raptor`, `owls`] }),
    ],
  })

  expect(aliases).toStrictEqual([[3, [`Owl`, `Strigiformes`]]])
})

test(`an alias starts with a capital letter, as a display name does`, () => {
  const { aliases } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [],
    verdicts: [accept(3, `Owls`, { aliases: [`owl`, `éagle owl`] })],
  })

  expect(aliases).toStrictEqual([[3, [`Owl`, `Éagle owl`]]])
})

test(`the answer pool is the accepted clades marked as answers, with their details`, () => {
  const { answers } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [
      {
        ott: 3,
        names: [],
        taxonName: `Strigiformes`,
        rank: `order`,
        article: `Owl`,
        photo: `Owl.jpg`,
        sitelinks: 0,
        age: 20,
        species: 2,
        lineage: [],
        sharedNames: [],
        examples: [],
      },
    ],
    verdicts: [accept(3, `Owls`, { answer: true }), accept(4, `Eagles`)],
  })

  expect(answers).toStrictEqual([
    {
      ott: 3,
      photo: { file: `Owl.jpg`, member: null },
      article: `Owl`,
      taxonName: `Strigiformes`,
      rank: `order`,
    },
  ])
})

test(`an answer without a photo shows its best-known member's`, () => {
  const photographed = (ott: number, photo: string, sitelinks: number) => ({
    ott,
    names: [],
    taxonName: `Taxon ${ott}`,
    rank: ``,
    article: ``,
    photo,
    sitelinks,
    age: 0,
    species: 1,
    lineage: [],
    sharedNames: [],
    examples: [],
  })

  const { answers } = buildGameData({
    ...SCHEDULING,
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

  expect(answers).toMatchObject([
    { ott: 3, photo: { file: `Tawny owl.jpg`, member: `Wood owls` } },
  ])
})

test(`an answer whose pooled members lack photos shows another member's`, () => {
  const { answers } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [
      {
        ott: 1,
        names: [`Eagle-owls`],
        taxonName: `Bubo`,
        rank: ``,
        article: ``,
        photo: `Eagle-owl.jpg`,
        sitelinks: 0,
        age: 0,
        species: 1,
        lineage: [],
        sharedNames: [],
        examples: [],
      },
    ],
    verdicts: [accept(3, `Owls`, { answer: true })],
  })

  expect(answers).toMatchObject([
    { ott: 3, photo: { file: `Eagle-owl.jpg`, member: `Eagle-owls` } },
  ])
})

test(`an alias that a shared display name also uses is dropped`, () => {
  const { aliases } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [],
    verdicts: [
      accept(6, `Robin`, { taxonName: `Erithacus` }),
      accept(2, `Robin`, { taxonName: `Strix`, aliases: [`robin`, `Strix`] }),
    ],
  })

  expect(aliases).toStrictEqual([[2, [`Strix`]]])
})

test(`the schedule keeps played answers, then puts never scheduled ones first`, () => {
  const verdicts = [1, 2, 3, 4, 6].map(ott =>
    accept(ott, `Clade ${ott}`, { answer: true }),
  )

  const { schedule } = buildGameData({
    ...SCHEDULING,
    keepThrough: 3,
    tree: TREE,
    candidates: [],
    verdicts,
    previous: { schedule: [4, 1, 4, 2] },
  })

  expect(schedule.slice(0, 3)).toStrictEqual([4, 1, 4])
  expect(new Set(schedule.slice(3, 6))).toStrictEqual(new Set([2, 3, 6]))
  expect(schedule.slice(6, 8)).toStrictEqual([1, 4])
})

test(`every pass after the first schedules each answer once`, () => {
  const verdicts = [1, 2, 3].map(ott =>
    accept(ott, `Clade ${ott}`, { answer: true }),
  )

  const { schedule } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [],
    verdicts,
  })

  expect(new Set(schedule.slice(3, 6))).toStrictEqual(new Set([1, 2, 3]))
  expect(schedule.length).toBeGreaterThan(3000)
})

test(`a played answer that left the guess pool stops the build`, () => {
  const build = () =>
    buildGameData({
      ...SCHEDULING,
      keepThrough: 1,
      tree: TREE,
      candidates: [],
      verdicts: [accept(1, `Bubo`, { answer: true })],
      previous: { schedule: [2] },
    })

  expect(build).toThrow(`left the Guess pool`)
})

test(`of namesakes where one contains the other, only the best known stays`, () => {
  const candidate = (ott: number, sitelinks: number) => ({
    ott,
    names: [],
    taxonName: `Taxon ${ott}`,
    rank: ``,
    article: ``,
    photo: ``,
    sitelinks,
    age: 0,
    species: 1,
    lineage: [],
    sharedNames: [],
    examples: [],
  })

  const { tree } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [candidate(3, 10), candidate(1, 20), candidate(4, 5)],
    verdicts: [accept(3, `Owls`), accept(1, `Owls`), accept(4, `Owls`)],
  })

  expect(tree.names.filter(Boolean)).toStrictEqual([
    `Owls (Taxon 1)`,
    `Owls (Taxon 4)`,
  ])
})

test(`of namesakes apart in the tree with one scientific name, only the best known stays`, () => {
  const candidate = (ott: number, sitelinks: number) => ({
    ott,
    names: [],
    taxonName: `Strix`,
    rank: ``,
    article: ``,
    photo: ``,
    sitelinks,
    age: 0,
    species: 1,
    lineage: [],
    sharedNames: [],
    examples: [],
  })

  const { tree } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [candidate(2, 5), candidate(6, 20)],
    verdicts: [
      accept(2, `Owls`, { taxonName: `Strix` }),
      accept(6, `Owls`, { taxonName: `Strix` }),
    ],
  })

  expect(tree.names.filter(Boolean)).toStrictEqual([`Owls`])
  expect(tree.otts.filter(Boolean)).toStrictEqual([6])
})

test(`an answer whose candidate lacks an article gets the one its names lead to`, () => {
  const { answers } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [],
    verdicts: [accept(3, `Owls`, { answer: true })],
    articles: new Map([[3, `Owl`]]),
  })

  expect(answers).toMatchObject([{ ott: 3, article: `Owl` }])
})

test(`an answer whose scientific name the pipeline made up has none`, () => {
  const { answers } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [],
    verdicts: [
      accept(3, `Owls`, { answer: true, taxonName: `Clade of Strix and Bubo` }),
    ],
  })

  expect(answers).toMatchObject([{ ott: 3, taxonName: `` }])
})

test(`a species is an answer only when it's famous, while a group needn't be`, () => {
  const candidate = (ott: number, rank: string, sitelinks: number) => ({
    ott,
    names: [],
    taxonName: `Taxon ${ott}`,
    rank,
    article: ``,
    photo: ``,
    sitelinks,
    age: 0,
    species: 1,
    lineage: [],
    sharedNames: [],
    examples: [],
  })

  const { schedule } = buildGameData({
    ...SCHEDULING,
    tree: TREE,
    candidates: [
      candidate(1, `species`, 300),
      candidate(2, `species`, 20),
      candidate(3, `order`, 20),
    ],
    verdicts: [
      accept(1, `Eagle-owl`, { answer: true }),
      accept(2, `Tawny owl`, { answer: true }),
      accept(3, `Owls`, { answer: true }),
    ],
  })

  expect(new Set(schedule)).toStrictEqual(new Set([1, 3]))
})
