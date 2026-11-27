import { describe, expect, test } from 'vitest'
import { findMatches, normalizeQuery, toSearchable } from './match-names.ts'

const namesOf = (
  names: [string, number][],
  typed: string,
  guessedOtts: number[] = [],
) => {
  const matches = findMatches(
    toSearchable(names),
    normalizeQuery(typed),
    new Set(guessedOtts),
  )
  return matches.kind === `options`
    ? matches.options.map(({ name }) => name)
    : matches
}

describe(`findMatches`, () => {
  test.each([
    {
      scenario: `a whole word before a name's start`,
      names: [
        [`Carpenter ants`, 1],
        [`Common carp`, 2],
      ],
      typed: `carp`,
      expected: [`Common carp`, `Carpenter ants`],
    },
    {
      scenario: `a Display name with a word the query starts before an alias with it as a whole word`,
      names: [
        [`Butterflies`, 1],
        [`Lima bean`, 2],
        [`Butter bean`, 2],
      ],
      typed: `butter`,
      expected: [`Butterflies`, `Butter bean`],
    },
    {
      scenario: `an alias that is the query first`,
      names: [
        [`Pumapards`, 1],
        [`Cougar`, 2],
        [`Puma`, 2],
      ],
      typed: `puma`,
      expected: [`Puma`, `Pumapards`],
    },
    {
      scenario: `a whole word in the plural`,
      names: [
        [`Antelopes`, 1],
        [`Ants`, 2],
      ],
      typed: `ant`,
      expected: [`Ants`, `Antelopes`],
    },
    {
      scenario: `a plural ending in "ies" as a whole word of a singular ending in "y"`,
      names: [
        [`Fruit flies`, 1],
        [`Butterfly bush`, 2],
      ],
      typed: `fruit fly`,
      expected: [`Fruit flies`],
    },
    {
      scenario: `the whole name before a whole word`,
      names: [
        [`Ant lion`, 1],
        [`Ants`, 2],
      ],
      typed: `ant`,
      expected: [`Ants`, `Ant lion`],
    },
    {
      scenario: `a whole word at a name's start before a later one`,
      names: [
        [`Alpine rose`, 1],
        [`Roses`, 2],
      ],
      typed: `rose`,
      expected: [`Roses`, `Alpine rose`],
    },
    {
      scenario: `a name's start before a later word's`,
      names: [
        [`Giant anteater`, 1],
        [`Anteaters`, 2],
      ],
      typed: `antea`,
      expected: [`Anteaters`, `Giant anteater`],
    },
    {
      scenario: `a word's start before a match inside a word`,
      names: [
        [`Elephants`, 1],
        [`Phants`, 2],
      ],
      typed: `phant`,
      expected: [`Phants`, `Elephants`],
    },
  ] as {
    scenario: string
    names: [string, number][]
    typed: string
    expected: string[]
  }[])(`ranks $scenario`, ({ names, typed, expected }) => {
    const matched = namesOf(names, typed)

    expect(matched).toStrictEqual(expected)
  })

  test(`shows a Clade once, by its best-ranked name`, () => {
    const names: [string, number][] = [
      [`Wildcats`, 1],
      [`Cat family`, 1],
    ]

    const matched = namesOf(names, `cat`)

    expect(matched).toStrictEqual([`Cat family`])
  })

  test(`leaves out guessed Clades, and names one when nothing else matches`, () => {
    const names: [string, number][] = [[`Owls`, 1]]

    const matched = namesOf(names, `owl`, [1])

    expect(matched).toStrictEqual({ kind: `none`, guessedName: `Owls` })
  })

  test(`matches without accents`, () => {
    const names: [string, number][] = [[`Rhea`, 1]]

    const matched = namesOf(names, `rhéa`)

    expect(matched).toStrictEqual([`Rhea`])
  })
})
