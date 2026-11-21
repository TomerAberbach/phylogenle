import type { AskClaude } from '../sources/claude.ts'
import { isScientificDisplayName } from './verdicts.ts'
import type { AcceptedVerdict, Verdict } from './verdicts.ts'

/**
 * The English Display names of the accepted Verdicts that have no grammar
 * yet, each once. Scientific names always keep their capital and have no
 * plural, so they're left out
 */
export const listUnjudgedNames = (
  verdicts: Iterable<Verdict>,
  grammar: ReadonlyMap<string, NameGrammar>,
): string[] => [
  ...new Set(
    Iterator.from(verdicts)
      .filter(
        (verdict): verdict is AcceptedVerdict =>
          verdict.accept && !isScientificDisplayName(verdict),
      )
      .map(({ displayName }) => displayName)
      .filter(name => !grammar.has(name)),
  ),
]

/**
 * Asks Claude how each English name reads in the middle of a sentence, and
 * returns each name's grammar. Throws when the reply lists a name it wasn't
 * asked about
 */
export const judgeGrammar = async (
  names: string[],
  ask: AskClaude,
): Promise<Map<string, NameGrammar>> => {
  const reply = (await ask(
    `${GRAMMAR_INSTRUCTIONS}\n\nNames:\n${JSON.stringify(names, null, 1)}`,
    REPLY_SCHEMA,
  )) as { capitalized: string[]; collective: string[]; singular: string[] }
  const asked = new Set(names)
  const unknown = [
    ...reply.capitalized,
    ...reply.collective,
    ...reply.singular,
  ].filter(name => !asked.has(name))
  if (unknown.length > 0) {
    // A changed name would otherwise record its original as the default
    throw new Error(
      `The reply lists names it wasn't asked about: ${unknown.join(`, `)}`,
    )
  }
  const capitalized = new Set(reply.capitalized)
  const collective = new Set(reply.collective)
  const singular = new Set(reply.singular)
  return new Map(
    names.map(name => [
      name,
      {
        isCapitalized: capitalized.has(name),
        form: collective.has(name)
          ? `collective`
          : singular.has(name)
            ? `singular`
            : `plural`,
      },
    ]),
  )
}

/**
 * How an English Display name reads in the middle of a sentence: whether its
 * first word keeps its capital, as in "American crow", and its form
 */
export type NameGrammar = { isCapitalized: boolean; form: NameForm }

/**
 * How a name reads as a noun: a plural for several organisms, such as "Owls",
 * a singular noun for a group as a whole, such as "Beech family", or a
 * singular noun for one organism, such as "Lion"
 */
type NameForm = `plural` | `collective` | `singular`

const GRAMMAR_INSTRUCTIONS = `A daily guessing game about the tree of life puts the English names of groups and species of living things in the middle of sentences, such as "Both are stinging wasps", "The mystery clade is one of the owls", or "Both are in the beech family". Each name below is written in sentence case, so its first letter is always capitalized.

List three kinds of names. A name may be in more than one list, or in none:
- capitalized: names whose first word stays capitalized in the middle of a sentence, because it's a proper noun or comes from one: a place, a person, or a people, such as "American crow", "Bourke's parrot", "Old World monkeys", or "Galápagos dove". Leave out names that start with a common word, such as "Honey bees", "Splendid fairywren", or "Red fox"
- collective: a singular noun for a group as a whole, which reads after "in the", such as "Beech family", "Wheat tribe", "Cockroach order", or "Pea subfamily"
- singular: a singular noun for one organism, such as "Lion", "Common raven", or "Puna ibis", whose "s" is part of the name

Leave plural names out of the last two lists: a plural noun for several organisms, such as "Owls", "Honey bees", "Deer", or "Sac fungi", and a mass noun, such as "Cotton" or "Rye". Copy each name you list exactly as given`

const REPLY_SCHEMA = {
  type: `object`,
  properties: {
    capitalized: { type: `array`, items: { type: `string` } },
    collective: { type: `array`, items: { type: `string` } },
    singular: { type: `array`, items: { type: `string` } },
  },
  required: [`capitalized`, `collective`, `singular`],
  additionalProperties: false,
}
