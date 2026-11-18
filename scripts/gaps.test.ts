import { expect, test } from 'vitest'
import { parseDatedTree } from './dated-tree.ts'
import {
  findMissingGroups,
  FIRST_SUGGESTED_OTT,
  nameSuggestedClades,
  suggestNames,
} from './gaps.ts'

// Seals and walruses meet at an unnamed node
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
  const { suggestions } = suggestNames(
    TREE,
    [group(`Dog-like carnivorans`, [`Canoidea`, `Caniformia`])],
    0,
  )

  expect(suggestions).toStrictEqual([
    { ott: 4, taxonName: `Caniformia`, name: `Dog-like carnivorans` },
  ])
})

test(`a group without a matching scientific name goes to its members' unnamed ancestor`, () => {
  const { suggestions } = suggestNames(
    TREE,
    [
      group(
        `Pinnipeds`,
        [`Pinnipedia`],
        [`Phoca vitulina`, `Odobenus rosmarus`],
      ),
    ],
    FIRST_SUGGESTED_OTT + 4,
  )

  expect(suggestions).toStrictEqual([
    {
      ott: FIRST_SUGGESTED_OTT + 5,
      members: [`Phoca vitulina`, `Odobenus rosmarus`],
      name: `Pinnipeds`,
    },
  ])
})

test(`a scientific name whose node lacks the group's members gives way to the members' ancestor`, () => {
  // Pinus stands in for a homonym outside the carnivorans
  const { suggestions } = suggestNames(
    TREE,
    [group(`Dogs and seals`, [`Pinus`], [`Phoca vitulina`, `Canis lupus`])],
    0,
  )

  expect(suggestions).toStrictEqual([
    { ott: 4, taxonName: `Caniformia`, name: `Dogs and seals` },
  ])
})

test(`a group whose names each name several nodes or none is unmatched`, () => {
  const mulberries = group(`Mulberries`, [`Morus`], [`Morus alba`])

  const { unmatched } = suggestNames(TREE, [mulberries], 0)

  expect(unmatched).toStrictEqual([mulberries])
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
