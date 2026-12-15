import { FACTS_PER_ANSWER } from '../app/puzzle/answer-facts.ts'
import { containsName } from './names/contains-name.ts'
import type { AskClaude } from './sources/claude.ts'

/**
 * Asks Claude for `FACTS_PER_ANSWER` Answer facts about each Answer, from
 * vague to telling, and returns those of each Answer whose facts all keep its
 * names out. Logs each Answer it leaves out, which a later run asks about
 * again
 */
export const askForAnswerFacts = async (
  answers: FactSubject[],
  ask: AskClaude,
): Promise<Map<number, string[]>> => {
  const reply = (await ask(
    `${FACT_INSTRUCTIONS}\n\nClades:\n${JSON.stringify(
      answers.map(answer => ({
        ott: answer.ott,
        name: answer.name,
        neverUse: listForbiddenNames(answer),
        kind: answer.isSpecies ? `species` : `group`,
        wikipedia: answer.intro.slice(0, MAX_INTRO_LENGTH),
      })),
      null,
      1,
    )}`,
    REPLY_SCHEMA,
  )) as { answers: { ott: number; facts: string[] }[] }
  const factsByOtt = new Map(
    reply.answers.map(({ ott, facts }) => [ott, facts]),
  )
  const written = new Map<number, string[]>()
  for (const answer of answers) {
    const facts = factsByOtt.get(answer.ott)
    const problem =
      facts?.length === FACTS_PER_ANSWER
        ? facts.find(fact => !isUsableFact(fact, answer))
        : `${facts?.length ?? 0} facts`
    if (problem === undefined) {
      written.set(answer.ott, facts!)
    } else {
      console.warn(`Left out the facts about ${answer.name}: ${problem}`)
    }
  }
  return written
}

/** The names besides its Display name that an Answer's facts can't use */
export const listForbiddenNames = ({
  otherNames,
  taxonName,
}: Pick<FactSubject, `otherNames` | `taxonName`>): string[] =>
  [...otherNames, taxonName, genusOf(taxonName)].filter(Boolean)

/** Whether the game can show the fact, without its Answer's names or a pronoun */
export const isUsableFact = (
  fact: string,
  answer: Parameters<typeof mentionsName>[1],
): boolean => !startsWithPronoun(fact) && !mentionsName(fact, answer)

/**
 * Whether a fact starts with a pronoun for the Answer, which is a group or a
 * species, so neither "it" nor "they" suits every one
 */
export const startsWithPronoun = (fact: string): boolean =>
  /^(?:it|its|they|their)\b/iu.test(fact)

/**
 * Whether a fact uses one of the Answer's names, in the singular or the
 * plural, or the genus of its scientific name
 */
export const mentionsName = (
  fact: string,
  answer: Pick<FactSubject, `name` | `otherNames` | `taxonName`>,
): boolean => {
  const genus = genusOf(answer.taxonName)
  return [
    answer.name,
    ...answer.otherNames,
    answer.taxonName,
    genus.length >= MIN_CHECKED_GENUS_LENGTH ? genus : ``,
  ]
    .filter(Boolean)
    .some(name => containsName(fact, name))
}

/** The scientific name's first word, which is a species' genus */
const genusOf = (taxonName: string): string => taxonName.split(` `)[0]!

/**
 * The shortest genus to look for in a fact. Shorter ones, such as "Pan", can
 * be common words
 */
const MIN_CHECKED_GENUS_LENGTH = 5

/** An Answer to write facts about */
export type FactSubject = {
  ott: number
  /** Its Display name */
  name: string
  /** Its aliases */
  otherNames: string[]
  /** Its scientific name, or an empty string */
  taxonName: string
  isSpecies: boolean
  /** Its English Wikipedia article's introduction, or an empty string */
  intro: string
}

/** An Answer's saved Answer facts */
export type SavedAnswerFacts = {
  /** From vague to telling */
  facts: string[]
  /** How the second fact's Blind test went */
  blindTest: `untested` | `passed` | `givenAway`
}

/** The most characters of an introduction to send, enough for its facts */
const MAX_INTRO_LENGTH = 2000

/** What to write about each clade, before the list of clades */
const FACT_INSTRUCTIONS = `Write ${FACTS_PER_ANSWER} facts about each clade below for a daily guessing game. The player is trying to name the hidden clade and gets one more fact every few guesses, so order them from vague to telling:
1. Broad: what kind of living thing it is in everyday words, such as an animal, a plant, a fungus, or a microbe, and where it lives. Name no group smaller than that
2. What it looks like in general terms: its size, shape, or color, leaving out the features it's best known for, so that many other things living in the same places match
3. Where or how it lives, more specifically
4. Why people know it: its uses, foods, diseases, or place in culture
5. The most telling: a surprising trait that nearly gives it away

Write each fact as one plain phrase of at most 15 words, with a capital and a period, for an adult who never studied biology. Leave out its subject, which the game shows above it, and start with a noun phrase, such as "Small animals that live mostly in warm places." or "Mostly nocturnal hunters.", or "A symbol of wisdom in many cultures." Never start with "It", "They", or a verb, which reads as an instruction. For a group, use plural nouns, and for a species, singular ones. Never use the clade's name or any name in its neverUse list, even as a nickname or inside another word, since players can guess with those names. Also never use the name of a group it belongs to that would give it away, such as its genus or family, or the name of any of its members. Name no group it belongs to before fact 4. Each of facts 1 to 3 must also fit many other clades, so save anything that would let a player name it, such as a famous feature, for facts 4 and 5. Base the facts on its Wikipedia introduction, adding only what you're sure of. Reply with every clade, by its ott.`

/** The JSON schema of Claude's reply */
const REPLY_SCHEMA = {
  type: `object`,
  properties: {
    answers: {
      type: `array`,
      items: {
        type: `object`,
        properties: {
          ott: { type: `integer` },
          facts: {
            type: `array`,
            items: { type: `string` },
            minItems: FACTS_PER_ANSWER,
            maxItems: FACTS_PER_ANSWER,
          },
        },
        required: [`ott`, `facts`],
        additionalProperties: false,
      },
    },
  },
  required: [`answers`],
  additionalProperties: false,
}
