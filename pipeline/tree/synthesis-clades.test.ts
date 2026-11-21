import { expect, test } from 'vitest'
import { parseDatedTree } from './dated-tree.ts'
import { nameSynthesisClades } from './synthesis-clades.ts'

/**
 * The synthesis has Carnivora as a polytomy, which the Dated tree resolved
 * and left unlabeled
 */
const SYNTHESIS = parseDatedTree(
  `((Cat_ott1,Dog_ott2,Bear_ott3,Seal_ott5)Carnivora_ott10,Horse_ott4)Laurasiatheria_ott20;`,
)

test(`an unlabeled node with a lost clade's tips takes its name`, () => {
  const dated = parseDatedTree(
    `((((Cat_ott1:30,Dog_ott2:30)mrcapoly:10,Seal_ott5:40)mrcapoly:10,Bear_ott3:50)mrcaott1ott3:30,Horse_ott4:80)Laurasiatheria_ott20;`,
  )

  const intruders = nameSynthesisClades(dated, SYNTHESIS)

  expect(intruders).toStrictEqual(new Map([[10, 0]]))
  expect([dated.names[1], dated.otts[1], dated.ages[1]]).toStrictEqual([
    `Carnivora`,
    10,
    50,
  ])
})

test(`a lost clade's node may hold a few intruders`, () => {
  const synthesis = parseDatedTree(
    `((A_ott1,B_ott2,C_ott3,D_ott4)Group_ott10,E_ott5,F_ott6)Root_ott20;`,
  )
  const dated = parseDatedTree(
    `((((A_ott1:1,B_ott2:1)mrcapoly:1,(C_ott3:1,E_ott5:1)mrcapoly:1)mrcapoly:1,D_ott4:3)mrcapoly:1,F_ott6:4)Root_ott20;`,
  )

  const intruders = nameSynthesisClades(dated, synthesis)

  expect(intruders).toStrictEqual(new Map([[10, 1]]))
})

test(`a lost clade whose node holds too many intruders stays unnamed`, () => {
  const dated = parseDatedTree(
    `(((Cat_ott1:30,Horse_ott4:30)mrcapoly:20,(Bear_ott3:40,Seal_ott5:40)mrcapoly:10)mrcaott1ott3:30,Dog_ott2:80)Laurasiatheria_ott20;`,
  )

  const intruders = nameSynthesisClades(dated, SYNTHESIS)

  expect(intruders).toStrictEqual(new Map())
})

test(`a clade with one tip in the dated tree leaves the tip's name`, () => {
  const synthesis = parseDatedTree(
    `((Cat_ott1)Felis_ott30,Dog_ott2)Root_ott40;`,
  )
  const dated = parseDatedTree(`(Cat_ott1:1,Dog_ott2:1)Root_ott40;`)

  nameSynthesisClades(dated, synthesis)

  expect(dated.names).toStrictEqual([`Root`, `Cat`, `Dog`])
})
