import { expect, test } from 'vitest'
import { parseDatedTree } from '../tree/newick.ts'
import { buildCandidates } from './candidates.ts'

/** Owls and eagles, with a robin elsewhere in the tree */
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
  photo: ``,
  ...fields,
})

test(`a candidate gathers its names from common names, label, and article`, () => {
  const [owls] = buildCandidates({
    tree: TREE,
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

test(`items sharing an OTT pool their names under the best-known item`, () => {
  const [owls] = buildCandidates({
    tree: TREE,
    commonNames: [
      { item: `Q1`, name: `Strigiformes owls` },
      { item: `Q2`, name: `owls` },
    ],
    taxa: [
      taxon({ item: `Q1`, ott: 3, taxonName: `Strigiformes` }),
      taxon({ item: `Q2`, ott: 3, label: `owl`, article: `Owl` }),
    ],
    sitelinks: new Map([
      [`Q1`, 5],
      [`Q2`, 90],
    ]),
  })

  expect(owls).toMatchObject({
    names: [`owls`, `owl`, `Strigiformes owls`],
    taxonName: `Strigiformes`,
    article: `Owl`,
    sitelinks: 90,
  })
})

test(`a suggested name follows Wikidata's, or makes a candidate of a node without an item`, () => {
  const candidates = buildCandidates({
    tree: TREE,
    commonNames: [],
    taxa: [taxon({ item: `Q1`, ott: 3, label: `Owl` })],
    sitelinks: new Map(),
    suggestedNames: [
      { ott: 3, name: `Owls` },
      { ott: 5, name: `Land birds` },
    ],
  })

  expect(
    candidates.map(({ ott, taxonName, names }) => ({
      ott,
      taxonName,
      names,
    })),
  ).toStrictEqual([
    { ott: 3, taxonName: `Strigiformes`, names: [`Owl`, `Owls`] },
    { ott: 5, taxonName: `Telluraves`, names: [`Land birds`] },
  ])
})

test(`a candidate lists the best-known candidates inside it as examples, by their Display names or else their scientific names`, () => {
  const [, owls] = buildCandidates({
    tree: TREE,
    commonNames: [
      { item: `Q2`, name: `Wood owls` },
      { item: `Q3`, name: `Vandalized name` },
    ],
    taxa: [
      taxon({ item: `Q1`, ott: 3, taxonName: `Strigiformes` }),
      taxon({ item: `Q2`, ott: 2, taxonName: `Strix` }),
      taxon({ item: `Q3`, ott: 1, taxonName: `Bubo` }),
    ],
    sitelinks: new Map([
      [`Q1`, 3],
      [`Q2`, 9],
      [`Q3`, 1],
    ]),
    displayNames: new Map([[2, `Wood owls`]]),
  })

  expect(owls).toMatchObject({
    taxonName: `Strigiformes`,
    examples: [`Wood owls`, `Bubo`],
  })
})

test(`a candidate records its clade's age, size, and named ancestors`, () => {
  const [owls] = buildCandidates({
    tree: TREE,
    commonNames: [],
    taxa: [taxon({ item: `Q1`, ott: 3, taxonName: `Strigiformes` })],
    sitelinks: new Map(),
  })

  expect(owls).toMatchObject({
    age: 20,
    speciesCount: 2,
    lineage: [`Telluraves`, `Aves`],
  })
})

test(`candidates sharing a name each list the other`, () => {
  const candidates = buildCandidates({
    tree: TREE,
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
    commonNames: [],
    taxa: [taxon({ item: `Q4`, ott: 1, taxonName: `Bubo` })],
    sitelinks: new Map(),
  })

  expect(candidates).toStrictEqual([])
})

test(`an OTT no node of the tree has isn't a candidate`, () => {
  const candidates = buildCandidates({
    tree: TREE,
    commonNames: [{ item: `Q5`, name: `dodo` }],
    taxa: [taxon({ item: `Q5`, ott: 99 })],
    sitelinks: new Map(),
  })

  expect(candidates).toStrictEqual([])
})

test(`candidates are ordered by sitelinks, best known first`, () => {
  const candidates = buildCandidates({
    tree: TREE,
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

test(`a reviewed scientific name, rank, and article replace Wikidata's, whose scientific name isn't a common name`, () => {
  const [bubo] = buildCandidates({
    tree: TREE,
    commonNames: [{ item: `Q1`, name: `Eagle-owls` }],
    taxa: [
      taxon({
        item: `Q1`,
        ott: 1,
        taxonName: `Spoderman`,
        label: `Spoderman`,
        rank: `species`,
        article: `Spoderman`,
      }),
    ],
    sitelinks: new Map(),
    reviewedTaxonNames: [
      {
        ott: 1,
        taxonName: `Bubo`,
        rank: `genus`,
        article: `Eagle-owl`,
        reason: ``,
      },
    ],
  })

  expect(bubo).toMatchObject({
    names: [`Eagle-owls`],
    taxonName: `Bubo`,
    rank: `genus`,
    article: `Eagle-owl`,
  })
})
