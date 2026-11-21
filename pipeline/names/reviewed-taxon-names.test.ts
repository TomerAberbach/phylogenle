import { expect, test } from 'vitest'
import { candidate } from '../../test/candidate.ts'
import { parseDatedTree } from '../tree/newick.ts'
import {
  applyReviewedTaxonNames,
  listUnreviewedTaxonNames,
} from './reviewed-taxon-names.ts'
import type { ReviewedTaxonName } from './reviewed-taxon-names.ts'

const TREE = parseDatedTree(`(Apis_ott1:10,Homo_sapiens_ott2:10)Root_ott3;`)

const review = (
  ott: number,
  taxonName: string,
  rank: string,
): ReviewedTaxonName => ({ ott, taxonName, rank, reason: `` })

test(`a reviewed name replaces the scientific name, and the rank where there is one`, () => {
  const reviewed = [review(1, `Apis mellifera`, `species`)]

  const candidates = applyReviewedTaxonNames(
    [candidate(1, { taxonName: `Spoderman`, rank: `genus` }), candidate(2)],
    reviewed,
  )
  const verdicts = applyReviewedTaxonNames(
    [{ ott: 1, taxonName: `Spoderman` }],
    reviewed,
  )

  expect(candidates).toMatchObject([
    { ott: 1, taxonName: `Apis mellifera`, rank: `species` },
    { ott: 2, taxonName: `Taxon 2` },
  ])
  expect(verdicts).toStrictEqual([{ ott: 1, taxonName: `Apis mellifera` }])
})

test(`an answer's name that differs from the tree's is unreviewed until reviewed`, () => {
  const answers = [
    { ott: 1, photo: null, article: ``, taxonName: `Spoderman`, rank: `` },
    { ott: 2, photo: null, article: ``, taxonName: `Homo sapiens`, rank: `` },
    { ott: 3, photo: null, article: ``, taxonName: `Vulpes`, rank: `` },
  ]

  const unreviewed = listUnreviewedTaxonNames(TREE, answers, [
    review(3, `Vulpes`, `genus`),
  ])

  expect(unreviewed).toStrictEqual([
    { ott: 1, taxonName: `Spoderman`, treeName: `Apis` },
  ])
})

test(`a reviewed article replaces the Candidate's`, () => {
  const reviewed = [{ ...review(1, `Propithecus`, `genus`), article: `Sifaka` }]

  const candidates = applyReviewedTaxonNames(
    [candidate(1, { taxonName: `Protopithecus`, article: `Protopithecus` })],
    reviewed,
  )

  expect(candidates).toMatchObject([
    { taxonName: `Propithecus`, article: `Sifaka` },
  ])
})
