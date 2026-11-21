import { expect, test } from 'vitest'
import { applyVerdictOverrides } from './verdict-overrides.ts'
import type { Verdict } from './verdicts.ts'

const reviewed = (): Map<number, Verdict> =>
  new Map([
    [
      1,
      {
        ott: 1,
        taxonName: `Felidae`,
        names: [`cats`],
        accept: true,
        displayName: `Cats`,
        aliases: [`Felidae`],
        answer: true,
        audited: false,
        reason: `Review`,
      },
    ],
  ])

test(`an override replaces a verdict's judgment and keeps its reviewed names`, () => {
  const verdicts = applyVerdictOverrides(reviewed(), [
    {
      ott: 1,
      accept: true,
      displayName: `Cat family`,
      aliases: [`Cats`, `Felidae`],
      answer: false,
      reason: `Kept apart from the cat`,
    },
  ])

  expect(verdicts.get(1)).toStrictEqual({
    ott: 1,
    taxonName: `Felidae`,
    names: [`cats`],
    accept: true,
    displayName: `Cat family`,
    aliases: [`Cats`, `Felidae`],
    answer: false,
    audited: true,
    reason: `Override: Kept apart from the cat`,
  })
})

test(`an override can reject a verdict`, () => {
  const verdicts = applyVerdictOverrides(reviewed(), [
    { ott: 1, accept: false, reason: `Wrong node` },
  ])

  expect(verdicts.get(1)).toStrictEqual({
    ott: 1,
    taxonName: `Felidae`,
    names: [`cats`],
    accept: false,
    reason: `Override: Wrong node`,
  })
})

test(`an override without a verdict to replace throws`, () => {
  expect(() =>
    applyVerdictOverrides(reviewed(), [
      { ott: 2, accept: false, reason: `Wrong node` },
    ]),
  ).toThrow(`OTT 2`)
})
