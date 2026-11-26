import { expect, test } from 'vitest'
import { parseDatedTree } from '../tree/newick.ts'
import {
  applyReviewedTaxonNames,
  listUnreviewedTaxonNames,
} from './reviewed-taxon-names.ts'
import type { ReviewedTaxonName } from './reviewed-taxon-names.ts'
import type { Verdict } from './verdicts.ts'

const TREE = parseDatedTree(`(Apis_ott1:10,Homo_sapiens_ott2:10)Root_ott3;`)

const review = (
  ott: number,
  taxonName: string,
  rank: string,
): ReviewedTaxonName => ({ ott, taxonName, rank, reason: `` })

test(`a reviewed name replaces a verdict's scientific name`, () => {
  const verdicts: Verdict[] = [
    { ott: 1, taxonName: `Spoderman`, names: [], accept: false, reason: `` },
    { ott: 2, taxonName: `Homo sapiens`, names: [], accept: false, reason: `` },
  ]

  const reviewed = applyReviewedTaxonNames(
    new Map(verdicts.map(verdict => [verdict.ott, verdict])),
    [review(1, `Apis mellifera`, `species`)],
  )

  expect(reviewed.values().toArray()).toMatchObject([
    { ott: 1, taxonName: `Apis mellifera` },
    { ott: 2, taxonName: `Homo sapiens` },
  ])
})

test(`an answer's name that differs from the tree's is unreviewed until reviewed`, () => {
  const answers = [
    {
      ott: 1,
      photo: null,
      article: ``,
      taxonName: `Spoderman`,
      rank: ``,
      facts: [],
      disputedGroups: [],
    },
    {
      ott: 2,
      photo: null,
      article: ``,
      taxonName: `Homo sapiens`,
      rank: ``,
      facts: [],
      disputedGroups: [],
    },
    {
      ott: 3,
      photo: null,
      article: ``,
      taxonName: `Vulpes`,
      rank: ``,
      facts: [],
      disputedGroups: [],
    },
  ]

  const unreviewed = listUnreviewedTaxonNames(TREE, answers, [
    review(3, `Vulpes`, `genus`),
  ])

  expect(unreviewed).toStrictEqual([
    { ott: 1, taxonName: `Spoderman`, treeName: `Apis` },
  ])
})
