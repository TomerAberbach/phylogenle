import { spellings } from '../app/puzzle/spellings.ts'
import { isUsableFact, listForbiddenNames } from './answer-facts.ts'
import type { FactSubject } from './answer-facts.ts'
import type { AskClaude } from './sources/claude.ts'

/**
 * Blind tests each Answer's second Answer fact, and rewrites it more vaguely
 * while it gives the Answer away, up to `MAX_REWRITES` times. A rewrite the
 * game can't show counts as giving the Answer away. Returns every
 * Answer's facts. When no rewrite helps, as when the first fact alone gives the
 * Answer away, they have the first rewrite, the least vague. Throws when a reply
 * misses an Answer
 */
export const blindTestSecondFacts = async (
  answers: BlindTestSubject[],
  ask: AskClaude,
): Promise<Map<number, BlindTestResult>> => {
  const results = new Map<number, BlindTestResult>()
  let pending: Attempt[] = answers.map(answer => ({
    answer,
    secondFacts: [answer.facts[1]!],
  }))
  for (let round = 0; round <= MAX_REWRITES && pending.length > 0; round++) {
    // An Answer whose rewrite the game can't show still gives itself away
    const rewritten =
      round === 0 ? pending : await rewriteSecondFacts(pending, ask)
    const tested = rewritten.filter(
      ({ secondFacts }) => secondFacts.length === round + 1,
    )
    const givenAway =
      tested.length === 0
        ? new Set<number>()
        : await findGivenAway(
            tested.map(({ answer, secondFacts }) =>
              withSecondFact(answer, secondFacts.at(-1)!),
            ),
            ask,
          )
    for (const { answer, secondFacts } of tested) {
      if (!givenAway.has(answer.ott)) {
        results.set(answer.ott, {
          facts: answer.facts.with(1, secondFacts.at(-1)!),
          isGivenAway: false,
        })
      }
    }
    pending = rewritten.filter(({ answer }) => !results.has(answer.ott))
  }
  for (const { answer, secondFacts } of pending) {
    results.set(answer.ott, {
      facts: answer.facts.with(1, secondFacts[1] ?? secondFacts[0]!),
      isGivenAway: true,
    })
  }
  return results
}

const withSecondFact = (
  answer: BlindTestSubject,
  secondFact: string,
): BlindTestSubject => ({
  ...answer,
  facts: answer.facts.with(1, secondFact),
})

/** The OTTs of the Answers every guesser names from the first two facts */
const findGivenAway = async (
  answers: BlindTestSubject[],
  ask: AskClaude,
): Promise<Set<number>> => {
  const prompt = `${GUESS_INSTRUCTIONS}\n\nPuzzles:\n${JSON.stringify(
    answers.map(({ facts }, id) => ({ id, hints: facts.slice(0, 2) })),
  )}`
  const replies = (await Promise.all(
    Array.from({ length: GUESSERS }, () => ask(prompt, GUESS_SCHEMA)),
  )) as { puzzles: { id: number; guess: string }[] }[]
  const guessesById = replies.map(
    ({ puzzles }) => new Map(puzzles.map(({ id, guess }) => [id, guess])),
  )
  const missing = answers.find((_, id) =>
    guessesById.some(guesses => !guesses.has(id)),
  )
  if (missing) {
    throw new Error(`A reply misses the guess at ${missing.name}`)
  }
  return new Set(
    answers
      .filter((answer, id) =>
        guessesById.every(guesses => isNameOf(guesses.get(id)!, answer)),
      )
      .map(({ ott }) => ott),
  )
}

const isNameOf = (
  guess: string,
  { name, otherNames, taxonName }: BlindTestSubject,
): boolean => {
  const guessed = spellings(guess)
  return [name, ...otherNames, taxonName]
    .filter(Boolean)
    .some(known => guessed.includes(known.toLowerCase()))
}

/** Adds a vaguer second fact to each, unless the game can't show it */
const rewriteSecondFacts = async (
  attempts: Attempt[],
  ask: AskClaude,
): Promise<Attempt[]> => {
  const { clades } = (await ask(
    `${REWRITE_INSTRUCTIONS}\n\nClades:\n${JSON.stringify(
      attempts.map(({ answer, secondFacts }) => ({
        ott: answer.ott,
        name: answer.name,
        neverUse: listForbiddenNames(answer),
        kind: answer.isSpecies ? `species` : `group`,
        firstHint: answer.facts[0],
        tooTelling: secondFacts,
        laterHints: answer.facts.slice(2),
      })),
    )}`,
    REWRITE_SCHEMA,
  )) as { clades: { ott: number; hint: string }[] }
  const hints = new Map(clades.map(({ ott, hint }) => [ott, hint]))
  return attempts.map(attempt => {
    const { answer, secondFacts } = attempt
    const hint = hints.get(answer.ott)
    if (hint === undefined) {
      throw new Error(`The reply misses the hint about ${answer.name}`)
    }
    return isShowable(hint, answer)
      ? { answer, secondFacts: [...secondFacts, hint] }
      : attempt
  })
}

const isShowable = (hint: string, answer: BlindTestSubject): boolean =>
  hint.trim().split(/\s+/u).length <= MAX_FACT_WORDS &&
  hint.trim() !== `` &&
  isUsableFact(hint, answer)

/** The most words the instructions allow in a fact */
const MAX_FACT_WORDS = 15

/** An Answer and its second facts so far, the original first */
type Attempt = { answer: BlindTestSubject; secondFacts: string[] }

/** An Answer with its Answer facts */
export type BlindTestSubject = Omit<FactSubject, `intro`> & { facts: string[] }

type BlindTestResult = {
  facts: string[]
  /** Whether every guesser still names the Answer after the last rewrite */
  isGivenAway: boolean
}

/** More rewrites would leave facts that say nothing */
const MAX_REWRITES = 2

/** Claude knows more than players do, so a fact fails only when all agree */
const GUESSERS = 3

const GUESS_INSTRUCTIONS = `A daily guessing game hides a species or group of living things that typical adults know by name. You are a typical English-speaking adult who never studied biology. For each puzzle below, from only its hints, give your best guess at the hidden name, as a common English name without an article, plural for a group and singular for a species. The puzzles are independent. Reply for every puzzle by its id.`

const REWRITE_INSTRUCTIONS = `A daily guessing game hides one clade and shows hints about it, from vague to telling. For each clade below, players named it right after the second hint, which is too early. Write a vaguer second hint. The hints in tooTelling were all too telling together with firstHint.

Start from the last hint in tooTelling and change as little as needed: drop or blur the trait that points to this clade, or the combination of traits, and keep the ordinary ones. "Long-tailed and long-legged animals with shaggy crests and streaky plumage." becomes "Medium-sized, long-legged animals with streaky brown coloring.", and "Enormous animals, with males weighing up to about four tonnes." becomes "Heavy-bodied animals with short fur.".

The hint must be true and describe looks. It must still help the player picture something: give a real size, build, covering, texture, or color. Never state what holds for nearly everything that fits firstHint, such as "Animals bigger than most insects.", "Animals with four legs.", "A plant that produces flowers.", or "Animals that are mostly plain in color.". Leave out any feature people picture when they think of this clade. Don't repeat laterHints.

Write one plain phrase of at most 15 words, with a capital and a period, for an adult who never studied biology. Start with a noun phrase, such as "Medium-sized animals with short fur.", and never with "It", "They", or a verb. For a group, use plural nouns, and for a species, singular ones. Never use the clade's name or any name in neverUse, and name no group it belongs to smaller than animals, plants, or fungi, unless firstHint does. Reply with every clade, by its ott.`

const listSchema = (
  list: string,
  properties: Record<string, object>,
): object => ({
  type: `object`,
  properties: {
    [list]: {
      type: `array`,
      items: {
        type: `object`,
        properties,
        required: Object.keys(properties),
        additionalProperties: false,
      },
    },
  },
  required: [list],
  additionalProperties: false,
})

const GUESS_SCHEMA = listSchema(`puzzles`, {
  id: { type: `integer` },
  guess: { type: `string` },
})

const REWRITE_SCHEMA = listSchema(`clades`, {
  ott: { type: `integer` },
  hint: { type: `string` },
})
