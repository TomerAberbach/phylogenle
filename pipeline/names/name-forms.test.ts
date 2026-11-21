import { expect, test } from 'vitest'
import { judgeNameForms } from './name-forms.ts'

test(`a name the reply doesn't list is plural`, async () => {
  const reply = { collective: [`Beech family`], singular: [`Lion`] }

  const forms = await judgeNameForms([`Beech family`, `Lion`, `Owls`], () =>
    Promise.resolve(reply),
  )

  expect(forms).toStrictEqual(
    new Map([
      [`Beech family`, `collective`],
      [`Lion`, `singular`],
      [`Owls`, `plural`],
    ]),
  )
})

test(`a reply listing a name it wasn't asked about throws`, async () => {
  const reply = { collective: [`Beech Family`], singular: [] }

  await expect(
    judgeNameForms([`Beech family`], () => Promise.resolve(reply)),
  ).rejects.toThrow(`Beech Family`)
})
