import { expect, test } from 'vitest'
import type { AskClaude } from '../sources/claude.ts'
import { auditVerdicts } from './audit.ts'
import type { AcceptedVerdict } from './verdicts.ts'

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
  (corrections: object[]): AskClaude =>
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
