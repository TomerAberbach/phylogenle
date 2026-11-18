import { expect, test } from 'vitest'
import {
  keepMatchesWithTaxonNames,
  parseSourceIds,
  resolveLinks,
} from './wikidata-links.ts'

test(`a taxon's source IDs keep only the taxonomies Wikidata records`, () => {
  const sourceIds = parseSourceIds(`silva:AB1,ncbi:8570,worms:196112,h2007:X`)

  expect(sourceIds).toStrictEqual([`ncbi:8570`, `worms:196112`])
})

test(`an item whose matches agree links to their OTT`, () => {
  const links = resolveLinks([
    { item: `Q7372`, ott: 78_477 },
    { item: `Q7372`, ott: 78_477 },
  ])

  expect(links).toStrictEqual(new Map([[`Q7372`, 78_477]]))
})

test(`an item whose matches disagree stays unlinked`, () => {
  const links = resolveLinks([
    { item: `Q1`, ott: 1 },
    { item: `Q1`, ott: 2 },
    { item: `Q2`, ott: 3 },
  ])

  expect(links).toStrictEqual(new Map([[`Q2`, 3]]))
})

test(`a match stays when the item has no scientific name or one of the taxon's names`, () => {
  const taxonNames = new Map([
    [78_477, new Set([`selachii`, `selachimorpha`])],
    [401_872, new Set([`anthophila`])],
  ])

  const kept = keepMatchesWithTaxonNames(
    [
      { item: `Q7372`, ott: 78_477 },
      { item: `Q2102`, ott: 401_872 },
      { item: `Q-moth`, ott: 78_477 },
    ],
    new Map([
      [`Q7372`, [`selachimorpha`]],
      [`Q-moth`, [`anthophila`]],
    ]),
    taxonNames,
  )

  expect(kept).toStrictEqual([
    { item: `Q7372`, ott: 78_477 },
    { item: `Q2102`, ott: 401_872 },
  ])
})
