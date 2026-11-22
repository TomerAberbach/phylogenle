import { expect, test } from 'vitest'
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

  const moved = attachTaxonomyPlacedTips(dated, SYNTHESIS)

  const adjutant = dated.otts.indexOf(3)
  expect(dated.names[dated.parents[adjutant]!]).toBe(`Ciconiidae`)
  expect(moved).toBeGreaterThanOrEqual(1)
})

test(`a tip the synthesis places in a resolved group stays`, () => {
  const dated = datedStorks()
  const marabou = dated.otts.indexOf(1)
  const parent = dated.parents[marabou]

  attachTaxonomyPlacedTips(dated, SYNTHESIS)

  expect(dated.parents[marabou]).toBe(parent)
})

test(`a tip placed only in its own genus stays, since a random order among congeners says little`, () => {
  const synthesis = parseDatedTree(
    `((Zea_mays_ott1,Zea_diploperennis_ott2,Zea_luxurians_ott3)Zea_ott10,Tripsacum_dactyloides_ott4)Maydeae_ott20;`,
  )
  const dated = parseDatedTree(
    `(((Zea_mays_ott1:1,Zea_diploperennis_ott2:1)mrcaott1ott2:1,Zea_luxurians_ott3:2)Zea_ott10:5,Tripsacum_dactyloides_ott4:7)Maydeae_ott20;`,
  )

  const moved = attachTaxonomyPlacedTips(dated, synthesis)

  expect(moved).toBe(0)
})
