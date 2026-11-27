import { expect, test } from 'vitest'
import {
  askForAnswerFacts,
  mentionsName,
  startsWithPronoun,
} from './answer-facts.ts'
import type { FactSubject } from './answer-facts.ts'

const SNOW_LEOPARD: FactSubject = {
  ott: 1,
  name: `Snow leopard`,
  otherNames: [`Ounce`],
  taxonName: `Panthera uncia`,
  isSpecies: true,
  intro: `The snow leopard is a big cat of Asia's mountains.`,
}

const FACTS = [
  `An animal of high mountains.`,
  `Thick grey fur with dark rosettes.`,
  `A hunter of wild sheep and goats on steep cliffs.`,
  `A symbol on the flags of several Central Asian cities.`,
  `A very long tail that wraps around the face for warmth.`,
]

test.each([
  { case: `its name in the plural`, fact: `Snow leopards roam Asia.` },
  { case: `an alias`, fact: `It is also called the ounce.` },
  { case: `its genus`, fact: `It is the smallest of the panthera cats.` },
])(`a fact that uses $case mentions the answer`, ({ fact }) => {
  expect(mentionsName(fact, SNOW_LEOPARD)).toBe(true)
})

test(`a fact that uses a short name mentions the answer`, () => {
  const owls = { ...SNOW_LEOPARD, name: `Owls`, taxonName: `Strigiformes` }

  expect(mentionsName(`An owl hunts at night.`, owls)).toBe(true)
})

test(`a fact that only shares part of a word with a name doesn't mention the answer`, () => {
  expect(mentionsName(`Its fur bounces light.`, SNOW_LEOPARD)).toBe(false)
})

test(`an answer whose facts keep its names out gets them, and the others are left out`, async () => {
  const otter: FactSubject = {
    ...SNOW_LEOPARD,
    ott: 2,
    name: `Sea otter`,
    otherNames: [],
    taxonName: `Enhydra lutris`,
  }
  const reply = {
    answers: [
      { ott: 1, facts: FACTS },
      { ott: 2, facts: [...FACTS.slice(0, 4), `Sea otters hold hands.`] },
    ],
  }

  const facts = await askForAnswerFacts([SNOW_LEOPARD, otter], () =>
    Promise.resolve(reply),
  )

  expect(facts).toStrictEqual(new Map([[1, FACTS]]))
})

test.each([
  { fact: `They hunt at night.`, expected: true },
  { fact: `Its fur is thick.`, expected: true },
  { fact: `Italian hillsides are its home.`, expected: false },
  { fact: `Mostly nocturnal hunters.`, expected: false },
])(
  `whether "$fact" starts with a pronoun is $expected`,
  ({ fact, expected }) => {
    expect(startsWithPronoun(fact)).toBe(expected)
  },
)
