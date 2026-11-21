import { expect, test } from 'vitest'
import { parseDatedTree } from '../tree/newick.ts'
import {
  findMissingGroups,
  FIRST_SUGGESTED_OTT,
  nameSuggestedClades,
  suggestNames,
} from './gaps.ts'

/** Seals and walruses meet at an unnamed node */
const TREE = parseDatedTree(
  `(((Phoca_vitulina_ott1:20,Odobenus_rosmarus_ott2:20):20,Canis_lupus_ott3:40)Caniformia_ott4:10,(Pinus_ott5:1,Morus_ott6:1)Morus_ott7:50)Root_ott8;`,
)

const group = (
  name: string,
  scientificNames: string[],
  members: string[] = [],
) => ({ name, scientificNames, members })

test.each([
  { name: `Owls`, guessName: `owl` },
  { name: `Owl`, guessName: `Owls` },
  { name: `Butterfly`, guessName: `butterflies` },
  { name: `Foxes`, guessName: `Fox` },
])(`$name matches the guess name $guessName`, ({ name, guessName }) => {
  const missing = findMissingGroups([group(name, [])], [guessName])

  expect(missing).toStrictEqual([])
})

test(`a group whose name is only scientific is never missing`, () => {
  const missing = findMissingGroups(
    [group(`Candida albicans`, [`Candida albicans`])],
    [],
  )

  expect(missing).toStrictEqual([])
})

test(`a group no guess name matches is missing`, () => {
  const conifers = group(`Conifers`, [`Pinidae`])

  const missing = findMissingGroups([conifers], [`Pines`, `Cypresses`])

  expect(missing).toStrictEqual([conifers])
})

test(`a group's name goes to the node of its first scientific name that names one node`, () => {
  const { suggestedNames } = suggestNames(
    TREE,
    [group(`Dog-like carnivorans`, [`Canoidea`, `Caniformia`])],
    0,
    new Map(),
  )

  expect(suggestedNames).toStrictEqual([
    { ott: 4, taxonName: `Caniformia`, name: `Dog-like carnivorans` },
  ])
})

test(`a group without a matching scientific name goes to its members' unnamed ancestor`, () => {
  const { suggestedNames } = suggestNames(
    TREE,
    [
      group(
        `Pinnipeds`,
        [`Pinnipedia`],
        [`Phoca vitulina`, `Odobenus rosmarus`],
      ),
    ],
    FIRST_SUGGESTED_OTT + 4,
    new Map(),
  )

  expect(suggestedNames).toStrictEqual([
    {
      ott: FIRST_SUGGESTED_OTT + 5,
      members: [`Phoca vitulina`, `Odobenus rosmarus`],
      name: `Pinnipeds`,
    },
  ])
})

test(`a group whose members meet at an unnamed node an earlier group took is unmatched`, () => {
  const seals = [`Phoca vitulina`, `Odobenus rosmarus`]
  const badgers = group(`Badgers`, [], seals)

  const { suggestedNames, unmatched } = suggestNames(
    TREE,
    [group(`Pinnipeds`, [], seals), badgers],
    FIRST_SUGGESTED_OTT,
    new Map(),
  )

  expect(suggestedNames.map(({ name }) => name)).toStrictEqual([`Pinnipeds`])
  expect(unmatched).toStrictEqual([badgers])
})

test(`a scientific name whose node lacks the group's members gives way to the members' ancestor`, () => {
  // Pinus stands in for a homonym outside the carnivorans
  const { suggestedNames } = suggestNames(
    TREE,
    [group(`Dogs and seals`, [`Pinus`], [`Phoca vitulina`, `Canis lupus`])],
    0,
    new Map(),
  )

  expect(suggestedNames).toStrictEqual([
    { ott: 4, taxonName: `Caniformia`, name: `Dogs and seals` },
  ])
})

test(`a name that names nested nodes goes to the outermost`, () => {
  const { suggestedNames } = suggestNames(
    TREE,
    [group(`Mulberries`, [`Morus`], [`Morus alba`])],
    0,
    new Map(),
  )

  expect(suggestedNames).toStrictEqual([
    { ott: 7, taxonName: `Morus`, name: `Mulberries` },
  ])
})

test(`a name that names separate nodes goes to the one holding the group's members`, () => {
  const tree = parseDatedTree(
    `((Homo_sapiens_ott1:90,Macropus_rufus_ott2:90)Theria_ott3:10,(Biston_ott4:1,Erannis_ott5:1)Theria_ott6:99)Root_ott7;`,
  )

  const { suggestedNames } = suggestNames(
    tree,
    [group(`Therians`, [`Theria`], [`Homo sapiens`, `Macropus rufus`])],
    0,
    new Map(),
  )

  expect(suggestedNames).toStrictEqual([
    { ott: 3, taxonName: `Theria`, name: `Therians` },
  ])
})

test.each([
  { case: `separate nodes, without members`, names: [`Theria`] },
  { case: `no node`, names: [`Felidae`] },
])(`a group whose names each name $case is unmatched`, ({ names }) => {
  const tree = parseDatedTree(
    `((Homo_sapiens_ott1:90,Macropus_rufus_ott2:90)Theria_ott3:10,(Biston_ott4:1,Erannis_ott5:1)Theria_ott6:99)Root_ott7;`,
  )
  const therians = group(`Therians`, names)

  const { unmatched } = suggestNames(tree, [therians], 0, new Map())

  expect(unmatched).toStrictEqual([therians])
})

test(`a scientific name matches through a synonym of the node's taxon`, () => {
  const synonyms = new Map([[4, [`Canoidea`]]])

  const { suggestedNames } = suggestNames(
    TREE,
    [group(`Dog-like carnivorans`, [`Canoidea`])],
    0,
    synonyms,
  )

  expect(suggestedNames).toStrictEqual([
    { ott: 4, taxonName: `Caniformia`, name: `Dog-like carnivorans` },
  ])
})

test(`a name that names a node ignores another node's synonym`, () => {
  const synonyms = new Map([[3, [`Phoca vitulina`]]])

  const { suggestedNames } = suggestNames(
    TREE,
    [group(`Harbor seal`, [`Phoca vitulina`], [`Phoca vitulina`])],
    0,
    synonyms,
  )

  expect(suggestedNames).toStrictEqual([
    { ott: 1, taxonName: `Phoca vitulina`, name: `Harbor seal` },
  ])
})

test(`members the tree lacks are left out of the members' ancestor`, () => {
  const { suggestedNames } = suggestNames(
    TREE,
    [
      group(
        `Pinnipeds`,
        [],
        [`Phoca vitulina`, `Zalophus californianus`, `Odobenus rosmarus`],
      ),
    ],
    FIRST_SUGGESTED_OTT,
    new Map(),
  )

  expect(suggestedNames).toStrictEqual([
    {
      ott: FIRST_SUGGESTED_OTT + 1,
      members: [`Phoca vitulina`, `Odobenus rosmarus`],
      name: `Pinnipeds`,
    },
  ])
})

test(`a group with only one of its members on the tree is unmatched`, () => {
  const pinnipeds = group(
    `Pinnipeds`,
    [],
    [`Phoca vitulina`, `Zalophus californianus`],
  )

  const { unmatched } = suggestNames(TREE, [pinnipeds], 0, new Map())

  expect(unmatched).toStrictEqual([pinnipeds])
})

test(`a suggested clade names its members' unnamed ancestor`, () => {
  const tree = parseDatedTree(
    `((Phoca_vitulina_ott1:20,Odobenus_rosmarus_ott2:20):20,Canis_lupus_ott3:40)Caniformia_ott4;`,
  )

  nameSuggestedClades(tree, [
    {
      ott: FIRST_SUGGESTED_OTT,
      members: [`Phoca vitulina`, `Odobenus rosmarus`],
      name: `Pinnipeds`,
    },
  ])

  expect([tree.otts[1], tree.names[1]]).toStrictEqual([
    FIRST_SUGGESTED_OTT,
    `Clade of Phoca vitulina and Odobenus rosmarus`,
  ])
})

test.each([
  {
    case: `the tree lacks its members`,
    members: [`Phoca vitulina`, `Zalophus californianus`],
    error: `lacks members of the Suggested name Pinnipeds`,
  },
  {
    case: `its members meet at a named node`,
    members: [`Phoca vitulina`, `Canis lupus`],
    error: `meet at Caniformia (OTT 4), which already has a name`,
  },
])(`a Suggested name whose $case is refused`, ({ members, error }) => {
  const pinnipeds = { ott: FIRST_SUGGESTED_OTT, members, name: `Pinnipeds` }

  expect(() => nameSuggestedClades(TREE, [pinnipeds])).toThrow(error)
})
