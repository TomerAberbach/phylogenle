import { expect, test } from 'vitest'
import { blindTestOpeningFacts } from './blind-test.ts'
import type { BlindTestSubject } from './blind-test.ts'
import type { AskClaude } from './sources/claude.ts'

const OWLS: BlindTestSubject = {
  ott: 1,
  name: `Owls`,
  otherNames: [],
  taxonName: `Strigiformes`,
  isSpecies: false,
  facts: [
    `Animals of the night.`,
    `Round faces.`,
    `Third.`,
    `Fourth.`,
    `Fifth.`,
  ],
}

test(`a first fact every guesser names the answer from is rewritten before the second is tested`, async () => {
  const ask = replyInOrder([
    guess(`Owl`),
    guess(`Owl`),
    guess(`Owl`),
    rewrite(`Animals of woods.`),
    guess(`Bat`),
    guess(`Bat`),
    guess(`Bat`),
    ...missesByAll(),
  ])

  const results = await blindTestOpeningFacts([OWLS], ask)

  expect(results.get(1)).toStrictEqual({
    facts: [`Animals of woods.`, ...OWLS.facts.slice(1)],
    isGivenAway: false,
  })
})

test(`a second fact that not every guesser names the answer from stays`, async () => {
  const ask = replyInOrder([
    ...missesByAll(),
    guess(`Owl`),
    guess(`Owls`),
    guess(`Bat`),
  ])

  const results = await blindTestOpeningFacts([OWLS], ask)

  expect(results).toStrictEqual(
    new Map([[1, { facts: OWLS.facts, isGivenAway: false }]]),
  )
})

test(`a second fact every guesser names the answer from is rewritten, and the other facts stay`, async () => {
  const ask = replyInOrder([
    ...missesByAll(),
    guess(`Owl`),
    guess(`owls`),
    guess(`Strigiformes`),
    rewrite(`Medium-sized animals.`),
    guess(`Bat`),
    guess(`Bat`),
    guess(`Owl`),
  ])

  const results = await blindTestOpeningFacts([OWLS], ask)

  expect(results.get(1)).toStrictEqual({
    facts: [
      `Animals of the night.`,
      `Medium-sized animals.`,
      `Third.`,
      `Fourth.`,
      `Fifth.`,
    ],
    isGivenAway: false,
  })
})

test(`an answer every rewrite gives away gets the first rewrite`, async () => {
  const ask = replyInOrder([
    ...missesByAll(),
    guess(`Owl`),
    guess(`Owl`),
    guess(`Owl`),
    rewrite(`Medium-sized animals.`),
    guess(`Owl`),
    guess(`Owl`),
    guess(`Owl`),
    rewrite(`Animals.`),
    guess(`Owl`),
    guess(`Owl`),
    guess(`Owl`),
  ])

  const results = await blindTestOpeningFacts([OWLS], ask)

  expect(results.get(1)).toMatchObject({
    facts: { 1: `Medium-sized animals.` },
    isGivenAway: true,
  })
})

test.each([
  { case: `uses the answer's name`, hint: `Animals shaped like an owl.` },
  { case: `is blank`, hint: ` ` },
])(
  `a rewrite that $case counts as giving the answer away`,
  async ({ hint }) => {
    const ask = replyInOrder([
      ...missesByAll(),
      guess(`Owl`),
      guess(`Owl`),
      guess(`Owl`),
      rewrite(hint),
      rewrite(hint),
    ])

    const results = await blindTestOpeningFacts([OWLS], ask)

    expect(results.get(1)).toStrictEqual({
      facts: OWLS.facts,
      isGivenAway: true,
    })
  },
)

test(`a reply that misses an answer throws`, async () => {
  const ask = replyInOrder([
    ...missesByAll(),
    guess(`Bat`),
    guess(`Owl`),
    { puzzles: [] },
  ])

  await expect(blindTestOpeningFacts([OWLS], ask)).rejects.toThrow(`Owls`)
})

/** A guesser's reply about the only Answer */
const guess = (name: string) => ({ puzzles: [{ id: 0, guess: name }] })

/** A reply with a new second fact for {@link OWLS} */
const rewrite = (hint: string) => ({ clades: [{ ott: OWLS.ott, hint }] })

/** The replies of guessers who all miss the Answer */
const missesByAll = () => [guess(`Bat`), guess(`Bat`), guess(`Bat`)]

/** A Claude that gives the replies in order, whatever it's asked */
const replyInOrder = (replies: unknown[]): AskClaude => {
  const remaining = [...replies]
  return () => Promise.resolve(remaining.shift())
}
