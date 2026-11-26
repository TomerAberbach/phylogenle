import { expect, test } from 'vitest'
import { countTips } from './dated-tree.ts'
import { parseDatedTree } from './newick.ts'
import { attachTaxonomyPlacedTips } from './taxonomy-placed-tips.ts'

/**
 * The synthesis places the greater adjutant only in the stork family, which
 * splits four ways, and the marabou beside the white stork
 */
const SYNTHESIS = parseDatedTree(
  `((Leptoptilos_crumenifer_ott1,Ciconia_ciconia_ott2)mrcaott1ott2,Leptoptilos_dubius_ott3,Mycteria_ibis_ott4,Anastomus_oscitans_ott5)Ciconiidae_ott10;`,
)

/** The Dated tree resolved the family's split at random */
const datedStorks = () =>
  parseDatedTree(
    `((((Leptoptilos_crumenifer_ott1:24,Ciconia_ciconia_ott2:24)mrcaott1ott2:5,Leptoptilos_dubius_ott3:29)mrcaott1ott3:3,Mycteria_ibis_ott4:32)mrcaott1ott4:1,Anastomus_oscitans_ott5:33)Ciconiidae_ott10;`,
  )

test(`a tip the synthesis places only in its family splits from the family at its node`, () => {
  const dated = datedStorks()

  const tree = attachTaxonomyPlacedTips(dated, SYNTHESIS, new Set())

  const parentsOf = [3, 4].map(
    ott => tree.names[tree.parents[tree.otts.indexOf(ott)]!],
  )
  expect(parentsOf).toStrictEqual([`Ciconiidae`, `Ciconiidae`])
})

test(`a tip the synthesis places in a resolved group stays`, () => {
  const dated = datedStorks()
  const marabou = dated.otts.indexOf(1)
  const parent = dated.parents[marabou]

  attachTaxonomyPlacedTips(dated, SYNTHESIS, new Set())

  expect(dated.parents[marabou]).toBe(parent)
})

test(`a tip placed only in its own genus stays, since a random order among congeners says little`, () => {
  const synthesis = parseDatedTree(
    `((Zea_mays_ott1,Zea_diploperennis_ott2,Zea_luxurians_ott3)Zea_ott10,Tripsacum_dactyloides_ott4)Maydeae_ott20;`,
  )
  const dated = parseDatedTree(
    `(((Zea_mays_ott1:1,Zea_diploperennis_ott2:1)mrcaott1ott2:1,Zea_luxurians_ott3:2)Zea_ott10:5,Tripsacum_dactyloides_ott4:7)Maydeae_ott20;`,
  )

  const parents = [...dated.parents]

  attachTaxonomyPlacedTips(dated, synthesis, new Set())

  expect([...dated.parents]).toStrictEqual(parents)
})

test(`a tip moves only up to its nearest named ancestor, so it never leaves a named Clade`, () => {
  const dated = parseDatedTree(
    `(((((Leptoptilos_crumenifer_ott1:24,Ciconia_ciconia_ott2:24)mrcaott1ott2:5,Leptoptilos_dubius_ott3:29)Leptoptilos_ott9:3,Mycteria_ibis_ott4:32)mrcaott1ott4:1,Anastomus_oscitans_ott5:33)Ciconiidae_ott10);`,
  )
  const adjutant = dated.otts.indexOf(3)

  attachTaxonomyPlacedTips(dated, SYNTHESIS, new Set())

  expect(dated.names[dated.parents[adjutant]!]).toBe(`Leptoptilos`)
})

test(`a tip a Tree patch placed stays`, () => {
  const dated = datedStorks()
  const parents = [...dated.parents]

  attachTaxonomyPlacedTips(dated, SYNTHESIS, new Set([3, 4]))

  expect([...dated.parents]).toStrictEqual(parents)
})

test(`a split whose tips all move away is removed`, () => {
  // Both tips of the split are placed only in the family
  const dated = parseDatedTree(
    `(((Leptoptilos_dubius_ott3:29,Mycteria_ibis_ott4:29)mrcaott3ott4:3,(Leptoptilos_crumenifer_ott1:24,Ciconia_ciconia_ott2:24)mrcaott1ott2:8)mrcaott1ott3:1,Anastomus_oscitans_ott5:33)Ciconiidae_ott10;`,
  )

  const tree = attachTaxonomyPlacedTips(dated, SYNTHESIS, new Set())

  const root = tree.otts.indexOf(10)
  expect(countTips(tree)[root]).toBe(5)
})
