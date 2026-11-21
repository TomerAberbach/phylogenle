import { expect, test } from 'vitest'
import type { Candidate } from './candidates.ts'
import { reviewCandidates } from './verdicts.ts'
import type { Reviewer } from './verdicts.ts'

const candidate = (
  ott: number,
  taxonName: string,
  names: string[] = [],
): Candidate => ({
  ott,
  item: `Q${ott}`,
  names,
  taxonName,
  rank: ``,
  article: ``,
  photo: ``,
  sitelinks: 0,
  age: 0,
  species: 1,
  lineage: [],
  sharedNames: [],
  intruders: 0,
  examples: [],
})

const replyWith =
  (verdicts: object[]): Reviewer =>
  () =>
    Promise.resolve({ verdicts })

test(`each candidate gets the reviewer's verdict, with the names it judged`, async () => {
  const review = replyWith([
    {
      ott: 1,
      accept: true,
      displayName: `Owls`,
      aliases: [`owl`],
      answer: true,
      reason: `Owls are Strigiformes`,
    },
  ])

  const verdicts = await reviewCandidates(
    [candidate(1, `Strigiformes`, [`owl`])],
    review,
  )

  expect(verdicts).toStrictEqual([
    {
      ott: 1,
      taxonName: `Strigiformes`,
      names: [`owl`],
      accept: true,
      displayName: `Owls`,
      aliases: [`owl`],
      answer: true,
      audited: false,
      reason: `Owls are Strigiformes`,
    },
  ])
})

test(`a rejected candidate has no name and can't be an answer`, async () => {
  const review = replyWith([
    {
      ott: 2,
      accept: false,
      displayName: `Lizards`,
      aliases: [`lizard`],
      answer: true,
      reason: `Lizards exclude snakes`,
    },
  ])

  const [verdict] = await reviewCandidates([candidate(2, `Lacertilia`)], review)

  expect(verdict).toStrictEqual({
    ott: 2,
    taxonName: `Lacertilia`,
    names: [],
    reason: `Lizards exclude snakes`,
    accept: false,
  })
})

test(`a reply that misses a candidate fails`, async () => {
  const review = replyWith([])

  await expect(
    reviewCandidates([candidate(3, `Felidae`)], review),
  ).rejects.toThrow(`The reply has no verdict for OTT 3`)
})

test.each([``, `  `])(
  `a reply that accepts a candidate with the display name "%s" fails`,
  async displayName => {
    const review = replyWith([
      {
        ott: 4,
        accept: true,
        displayName,
        aliases: [],
        answer: false,
        reason: `Felidae are cats`,
      },
    ])

    await expect(
      reviewCandidates([candidate(4, `Felidae`)], review),
    ).rejects.toThrow(`The reply accepts OTT 4 with no displayName`)
  },
)

test(`an accepted display name is trimmed`, async () => {
  const review = replyWith([
    {
      ott: 5,
      accept: true,
      displayName: ` Cats `,
      aliases: [],
      answer: true,
      reason: `Felidae are cats`,
    },
  ])

  const [verdict] = await reviewCandidates([candidate(5, `Felidae`)], review)

  expect(verdict).toMatchObject({ displayName: `Cats` })
})
