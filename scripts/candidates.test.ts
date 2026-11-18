import { expect, test } from 'vitest'
import { buildCandidates } from './candidates.ts'
import { parseDatedTree } from './dated-tree.ts'

// Owls and eagles, with a robin elsewhere in the tree
const TREE = parseDatedTree(
  `(((Bubo_ott1:20,Strix_ott2:20)Strigiformes_ott3:40,Aquila_ott4:60)Telluraves_ott5:40,Erithacus_rubecula_ott6:100)Aves_ott7;`,
)

const taxon = (
  fields: Partial<Parameters<typeof buildCandidates>[0][`taxa`][number]> & {
    item: string
    ott: number
  },
) => ({
  label: ``,
  taxonName: ``,
  rank: ``,
  article: ``,
  image: ``,
  ...fields,
})

test(`a candidate gathers its names from common names, label, and article`, () => {
  const [owls] = buildCandidates({
    tree: TREE,
    intruders: new Map(),
    commonNames: [{ item: `Q1`, name: `owls` }],
    taxa: [
      taxon({
        item: `Q1`,
        ott: 3,
        label: `Owl`,
        taxonName: `Strigiformes`,
        article: `Owl_(bird)`,
      }),
    ],
    sitelinks: new Map(),
  })

  expect(owls?.names).toStrictEqual([`owls`, `Owl`])
})

test(`a candidate records its clade's age, size, and named ancestors`, () => {
  const [owls] = buildCandidates({
    tree: TREE,
    intruders: new Map(),
    commonNames: [],
    taxa: [taxon({ item: `Q1`, ott: 3, taxonName: `Strigiformes` })],
    sitelinks: new Map(),
  })

  expect(owls).toMatchObject({
    age: 20,
    species: 2,
    lineage: [`Telluraves`, `Aves`],
  })
})

test(`candidates sharing a name each list the other`, () => {
  const candidates = buildCandidates({
    tree: TREE,
    intruders: new Map(),
    commonNames: [
      { item: `Q2`, name: `Robin` },
      { item: `Q3`, name: `robin` },
    ],
    taxa: [
      taxon({ item: `Q2`, ott: 6, taxonName: `Erithacus rubecula` }),
      taxon({ item: `Q3`, ott: 2, taxonName: `Strix` }),
    ],
    sitelinks: new Map(),
  })

  expect(
    candidates.map(({ taxonName, sharedNames }) => [taxonName, sharedNames]),
  ).toStrictEqual([
    [`Strix`, [`Erithacus rubecula`]],
    [`Erithacus rubecula`, [`Strix`]],
  ])
})

test(`a species with no common name isn't a candidate`, () => {
  const candidates = buildCandidates({
    tree: TREE,
    intruders: new Map(),
    commonNames: [],
    taxa: [taxon({ item: `Q4`, ott: 1, taxonName: `Bubo` })],
    sitelinks: new Map(),
  })

  expect(candidates).toStrictEqual([])
})

test(`an OTT no node of the tree has isn't a candidate`, () => {
  const candidates = buildCandidates({
    tree: TREE,
    intruders: new Map(),
    commonNames: [{ item: `Q5`, name: `dodo` }],
    taxa: [taxon({ item: `Q5`, ott: 99 })],
    sitelinks: new Map(),
  })

  expect(candidates).toStrictEqual([])
})

test(`candidates are ordered by sitelinks, best known first`, () => {
  const candidates = buildCandidates({
    tree: TREE,
    intruders: new Map(),
    commonNames: [
      { item: `Q1`, name: `owls` },
      { item: `Q6`, name: `birds` },
    ],
    taxa: [
      taxon({ item: `Q1`, ott: 3, article: `Owl` }),
      taxon({ item: `Q6`, ott: 7, article: `Bird` }),
    ],
    sitelinks: new Map([
      [`Q1`, 10],
      [`Q6`, 20],
    ]),
  })

  expect(candidates.map(({ article }) => article)).toStrictEqual([
    `Bird`,
    `Owl`,
  ])
})
