import { expect, test } from 'vitest'
import { auditVerdicts } from './audit.ts'
import type { AcceptedVerdict, Reviewer } from './verdicts.ts'

const accepted = (
  ott: number,
  displayName: string,
  aliases: string[] = [],
): AcceptedVerdict => ({
  ott,
  taxonName: `Taxon ${ott}`,
  names: [displayName],
  reason: `Reviewed`,
  accept: true,
  displayName,
  aliases,
  answer: false,
  audited: false,
})

const replyWith =
  (corrections: object[]): Reviewer =>
  () =>
    Promise.resolve({ corrections })

test(`a verdict the audit leaves alone is marked audited`, async () => {
  const [verdict] = await auditVerdicts(
    [accepted(1, `Owls`)],
    new Map(),
    replyWith([]),
  )

  expect(verdict).toStrictEqual({ ...accepted(1, `Owls`), audited: true })
})

test(`a corrected verdict takes the audit's names and its reason`, async () => {
  const review = replyWith([
    {
      ott: 2,
      accept: true,
      displayName: `Bears`,
      aliases: [`bear`],
      answer: true,
      reason: `"Poop" is vandalism`,
    },
  ])

  const [verdict] = await auditVerdicts(
    [accepted(2, `Bears`, [`bear`, `poop`])],
    new Map(),
    review,
  )

  expect(verdict).toMatchObject({
    aliases: [`bear`],
    answer: true,
    audited: true,
    reason: `Audit: "Poop" is vandalism`,
  })
})

test(`a verdict the audit drops becomes a rejection`, async () => {
  const review = replyWith([
    {
      ott: 3,
      accept: false,
      displayName: ``,
      aliases: [],
      answer: false,
      reason: `"Apes" means a broader group`,
    },
  ])

  const [verdict] = await auditVerdicts(
    [accepted(3, `Apes`)],
    new Map(),
    review,
  )

  expect(verdict).toStrictEqual({
    ott: 3,
    taxonName: `Taxon 3`,
    names: [`Apes`],
    reason: `Audit: "Apes" means a broader group`,
    accept: false,
  })
})

test(`a correction that keeps a verdict with an empty display name fails`, async () => {
  const review = replyWith([
    {
      ott: 4,
      accept: true,
      displayName: ` `,
      aliases: [],
      answer: false,
      reason: `"Cats" is fine`,
    },
  ])

  await expect(
    auditVerdicts([accepted(4, `Cats`)], new Map(), review),
  ).rejects.toThrow(`The reply accepts OTT 4 with no displayName`)
})
