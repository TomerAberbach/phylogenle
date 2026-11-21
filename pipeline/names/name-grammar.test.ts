import { expect, test } from 'vitest'
import { judgeGrammar } from './name-grammar.ts'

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
