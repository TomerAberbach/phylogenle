import { expect, test } from 'vitest'
import { parseDatedTree } from './dated-tree.ts'
import { matchSameNodeTaxa, placeBrokenTaxa } from './place-taxa.ts'

/** Taxon 10 has members 1 to 5 in the taxonomy. Taxon 20 holds 10 and 6 to 9 */
const taxonomy = (parents: [number, number][]): Int32Array => {
  const taxonParents = new Int32Array(32)
  for (const [ott, parent] of parents) {
    taxonParents[ott] = parent
  }
  return taxonParents
}
const TAXONOMY = taxonomy([
  [1, 10],
  [2, 10],
  [3, 10],
  [4, 10],
  [5, 10],
  [10, 20],
  [6, 20],
  [7, 20],
  [8, 20],
  [9, 20],
])

test(`a broken taxon goes to the node holding most of its members`, () => {
  // Member 5 is misplaced among 6 to 9
  const tree = parseDatedTree(
    `((((A_ott1:1,B_ott2:1):1,C_ott3:2):1,D_ott4:3):1,(E_ott5:1,(F_ott6:1,G_ott7:1,H_ott8:1,I_ott9:1):1):3)Root_ott20;`,
  )

  const placements = placeBrokenTaxa(tree, TAXONOMY, [10])

  expect(placements).toStrictEqual([
    { ott: 10, node: tree.parents[tree.otts.indexOf(4)]!, intruders: 0 },
  ])
})

test(`a broken taxon whose best node holds too many intruders stays unplaced`, () => {
  const tree = parseDatedTree(
    `(((A_ott1:1,F_ott6:1):1,(B_ott2:1,G_ott7:1):1):1,((C_ott3:1,H_ott8:1):1,(D_ott4:1,I_ott9:1):1,E_ott5:2):1)Root_ott20;`,
  )

  const placements = placeBrokenTaxa(tree, TAXONOMY, [10])

  expect(placements).toStrictEqual([])
})

test(`a broken taxon leaves a node that already has a name`, () => {
  const tree = parseDatedTree(
    `((A_ott1:1,B_ott2:1,C_ott3:1,D_ott4:1,E_ott5:1)Named_ott30:1,(F_ott6:1,G_ott7:1,H_ott8:1,I_ott9:1):1)Root_ott20;`,
  )

  const placements = placeBrokenTaxa(tree, TAXONOMY, [10])

  expect(placements).toStrictEqual([])
})

test(`taxa that match the same node leave it to the closer match`, () => {
  // Taxon 11 has members 1 to 4, and sits in taxon 10 beside member 5
  const taxonParents = taxonomy([
    [1, 11],
    [2, 11],
    [3, 11],
    [4, 11],
    [11, 10],
    [5, 10],
    [10, 20],
    [6, 20],
    [7, 20],
    [8, 20],
    [9, 20],
  ])
  const tree = parseDatedTree(
    `((A_ott1:1,B_ott2:1,C_ott3:1,D_ott4:1):1,(E_ott5:1,F_ott6:1,G_ott7:1,H_ott8:1,I_ott9:1):1)Root_ott20;`,
  )

  const placements = placeBrokenTaxa(tree, taxonParents, [10, 11])

  expect(placements).toStrictEqual([{ ott: 11, node: 1, intruders: 0 }])
})

test(`a taxon the tree lacks matches the named node holding exactly its members`, () => {
  // Spheniscidae (10) is all of Sphenisciformes (20), and Acinonyx (11) has
  // one species
  const tree = parseDatedTree(
    `((Aptenodytes_ott1:1,Spheniscus_ott2:1)Sphenisciformes_ott20:9,Acinonyx_jubatus_ott3:10,Puma_ott4:10)Root_ott30;`,
  )
  const taxonomy = {
    otts: Int32Array.from([30, 20, 10, 1, 2, 11, 3, 4]),
    parents: Int32Array.from([0, 30, 20, 10, 10, 30, 11, 30]),
  }

  const matches = matchSameNodeTaxa(tree, taxonomy)

  expect(matches).toStrictEqual(
    new Map([
      [10, 20],
      [11, 3],
    ]),
  )
})

test(`a taxon whose members share a node with others matches nothing`, () => {
  const tree = parseDatedTree(
    `((A_ott1:1,B_ott2:1,C_ott3:1)Named_ott20:9,D_ott4:10)Root_ott30;`,
  )
  const taxonomy = {
    otts: Int32Array.from([30, 20, 10, 1, 2, 3, 4]),
    parents: Int32Array.from([0, 30, 20, 10, 10, 20, 30]),
  }

  const matches = matchSameNodeTaxa(tree, taxonomy)

  expect(matches).toStrictEqual(new Map())
})
