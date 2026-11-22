import { expect, test } from 'vitest'
import { parseGameTree } from '../test/game-tree.ts'
import { listGroupExamples } from './group-examples.ts'

const examplesOf = (
  newick: string,
  group: number,
  {
    sitelinks = {},
    species = [],
    scientific = [],
  }: {
    sitelinks?: Record<number, number>
    species?: number[]
    scientific?: number[]
  } = {},
): number[] =>
  (
    new Map(
      listGroupExamples(parseGameTree(newick), {
        sitelinksOf: ott => sitelinks[ott] ?? 0,
        isSpecies: ott => species.includes(ott),
        isScientific: ott => scientific.includes(ott),
      }),
    ).get(group) ?? []
  ).map(branch => branch[0]!)

test(`a group's examples come from its oldest branches`, () => {
  const examples = examplesOf(
    `((((Owls_ott1:10,Eagles_ott2:10)Birds_ott3:200,Turtles_ott4:210)mrcaott3ott4:50,Snakes_ott5:260)Reptiles_ott6:50,Humans_ott7:310)Amniotes_ott8;`,
    8,
    { sitelinks: { 3: 100 } },
  )

  expect(new Set(examples)).toStrictEqual(new Set([3, 4, 5, 7]))
})

test(`each branch gives its best-known group before a better-known species`, () => {
  const examples = examplesOf(
    `((Lion_ott1:5,Tiger_ott2:5)Big_cats_ott3:10,Lynxes_ott4:15,Ocelot_ott5:15,Caracal_ott6:15)Cat_family_ott7;`,
    7,
    { sitelinks: { 1: 300, 3: 100 }, species: [1, 2, 5, 6] },
  )

  expect(examples).toContain(3)
  expect(examples).not.toContain(1)
})

test(`a branch gives a name that reads well in a list before a better-known one`, () => {
  const examples = examplesOf(
    `((Hedgehogs_ott1:5,Gymnures_ott2:5)Hedgehogs_and_gymnures_ott3:10,Shrews_ott4:15)Eulipotyphlans_ott5;`,
    5,
    { sitelinks: { 1: 50, 2: 10, 3: 100, 4: 50 } },
  )

  expect(examples).toContain(1)
  expect(examples).not.toContain(3)
})

test(`each branch offers its best-known members in order`, () => {
  const tree = parseGameTree(
    `(((Lion_ott1:5,Tiger_ott2:5)Big_cats_ott3:10,Lynxes_ott4:15)Cats_ott5:5,Hyenas_ott6:20,Civets_ott7:20,Mongooses_ott8:20)Feliforms_ott9;`,
  )

  const branches = new Map(
    listGroupExamples(tree, {
      sitelinksOf: ott => ({ 5: 100, 3: 90, 4: 80, 1: 300 })[ott] ?? 0,
      isSpecies: ott => ott === 1 || ott === 2,
      isScientific: () => false,
    }),
  ).get(9)

  expect(branches).toContainEqual([5, 3, 4, 1, 2])
})

test(`a branch gives a member with a common name before a better-known scientific one`, () => {
  const examples = examplesOf(
    `((Lemna_ott1:5,Duckweed_ott2:5)Lemnoideae_ott3:10,Arums_ott4:15)Arum_family_ott5;`,
    5,
    { sitelinks: { 1: 100, 2: 10, 3: 200 }, species: [2], scientific: [1, 3] },
  )

  expect(examples).toContain(2)
  expect(examples).not.toContain(3)
})
