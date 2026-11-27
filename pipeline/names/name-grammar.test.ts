import { expect, test, vi } from 'vitest'
import {
  judgeGrammar,
  judgeMembers,
  listNamesWithoutMembers,
} from './name-grammar.ts'
import type { Verdict } from './verdicts.ts'

test(`each name gets its capital and form from the lists it's in, and is plural in neither form list`, async () => {
  const reply = {
    capitalized: [`American crow`],
    collective: [`Beech family`],
    singular: [`American crow`],
  }

  const grammar = await judgeGrammar(
    [`American crow`, `Beech family`, `Owls`],
    () => Promise.resolve(reply),
  )

  expect(grammar).toStrictEqual(
    new Map([
      [`American crow`, { isCapitalized: true, form: `singular` }],
      [`Beech family`, { isCapitalized: false, form: `collective` }],
      [`Owls`, { isCapitalized: false, form: `plural` }],
    ]),
  )
})

test(`a reply listing a name it wasn't asked about throws`, async () => {
  const reply = { capitalized: [], collective: [`Beech Family`], singular: [] }

  await expect(
    judgeGrammar([`Beech family`], () => Promise.resolve(reply)),
  ).rejects.toThrow(`Beech Family`)
})

test(`each name gets its member, and a mass noun its form`, async () => {
  const members = await judgeMembers([`Owls`, `Cotton`, `Fungi`], () =>
    Promise.resolve({
      names: [
        { name: `Owls`, member: `an owl`, isMass: false },
        { name: `Cotton`, member: `a cotton plant`, isMass: true },
        { name: `Fungi`, member: ``, isMass: false },
      ],
    }),
  )

  expect(members).toStrictEqual(
    new Map([
      [`Owls`, { form: `plural`, member: `an owl` }],
      [`Cotton`, { form: `mass`, member: `a cotton plant` }],
      [`Fungi`, { form: `plural`, member: null }],
    ]),
  )
})

test(`a member without an article is left out`, async () => {
  vi.spyOn(console, `warn`).mockImplementation(() => {})

  const members = await judgeMembers([`Owls`], () =>
    Promise.resolve({
      names: [{ name: `Owls`, member: `owl`, isMass: false }],
    }),
  )

  expect(members.size).toBe(0)
})

test(`a reply missing a name throws`, async () => {
  await expect(
    judgeMembers([`Owls`], () => Promise.resolve({ names: [] })),
  ).rejects.toThrow(`Owls`)
})

test(`accepted plural and mass names without a judged member are listed`, () => {
  const accept = (displayName: string): Verdict => ({
    ott: 1,
    taxonName: `Taxon`,
    names: [],
    accept: true,
    displayName,
    aliases: [],
    answer: false,
    audited: true,
    reason: ``,
  })

  const names = listNamesWithoutMembers(
    [accept(`Owls`), accept(`Fungi`), accept(`Lion`)],
    new Map([
      [`Owls`, { isCapitalized: false, form: `plural` }],
      [`Fungi`, { isCapitalized: false, form: `plural`, member: null }],
      [`Lion`, { isCapitalized: false, form: `singular` }],
      [`Unused`, { isCapitalized: false, form: `plural` }],
    ]),
  )

  expect(names).toStrictEqual([`Owls`])
})
