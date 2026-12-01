import { expect, test } from 'vitest'
import { listUntried, lostTrial, tryAnswers } from './answer-trials.ts'
import type { AskClaude } from './sources/claude.ts'

const OWLS = { ott: 1, name: `Owls`, aliases: [] }
const LIME = { ott: 2, name: `Persian lime`, aliases: [] }

const CASES = {
  answers: [
    { ott: 1, case: `A case` },
    { ott: 2, case: `A case` },
  ],
}

test(`a trial counts the judges who voted against each clade`, async () => {
  const againstLime = {
    answers: [
      { ott: 1, isAgainst: false },
      { ott: 2, isAgainst: true },
    ],
  }
  const againstNeither = {
    answers: [
      { ott: 1, isAgainst: false },
      { ott: 2, isAgainst: false },
    ],
  }

  const votes = await tryAnswers(
    [OWLS, LIME],
    replyInOrder([CASES, CASES, againstLime, againstNeither, againstLime]),
  )

  expect(votes).toStrictEqual(
    new Map([
      [1, 0],
      [2, 2],
    ]),
  )
})

test(`a reply that misses a clade throws`, async () => {
  const reply = { answers: [{ ott: 1, case: `A case` }] }

  await expect(
    tryAnswers([OWLS, LIME], replyInOrder([reply, reply])),
  ).rejects.toThrow(`misses 1`)
})

test.each([
  {
    scenario: `most votes against`,
    name: `Limes`,
    votesAgainst: 2,
    lost: true,
  },
  { scenario: `most votes for`, name: `Limes`, votesAgainst: 1, lost: false },
  {
    scenario: `most votes against its old name`,
    name: `Persian lime`,
    votesAgainst: 3,
    lost: false,
  },
])(
  `a clade with $scenario lost its trial: $lost`,
  ({ name, votesAgainst, lost }) => {
    const trials = new Map([[2, { name, votesAgainst }]])

    expect(lostTrial({ ott: 2, displayName: `Limes` }, trials)).toBe(lost)
  },
)

test(`clades never tried, or renamed since, are untried`, () => {
  const untried = listUntried(
    [
      { ott: 1, displayName: `Owls` },
      { ott: 2, displayName: `Limes` },
      { ott: 3, displayName: `Oaks` },
    ],
    new Map([
      [1, { name: `Owls`, votesAgainst: 0 }],
      [2, { name: `Persian lime`, votesAgainst: 2 }],
    ]),
  )

  expect(untried.map(({ ott }) => ott)).toStrictEqual([2, 3])
})

/** A Claude that gives the replies in order, whatever it's asked */
const replyInOrder = (replies: unknown[]): AskClaude => {
  const remaining = [...replies]
  return () => Promise.resolve(remaining.shift())
}
