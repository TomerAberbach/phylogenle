import type { AskClaude } from '../sources/claude.ts'
import { isScientificDisplayName } from './verdicts.ts'
import type { AcceptedVerdict, Verdict } from './verdicts.ts'

/**
 * The English Display names of the accepted Verdicts that the judgments lack,
 * each once. Scientific names always keep their capital and have no plural,
 * so they're left out
 */
export const listUnjudgedNames = (
  verdicts: Iterable<Verdict>,
  judgments: ReadonlyMap<string, unknown>,
): string[] => [
  ...new Set(
    Iterator.from(verdicts)
      .filter(
        (verdict): verdict is AcceptedVerdict =>
          verdict.accept && !isScientificDisplayName(verdict),
      )
      .map(({ displayName }) => displayName)
      .filter(name => !judgments.has(name)),
  ),
]

/**
 * Asks the reviewer which of the English names keep their first capital in the
 * middle of a sentence, and returns each name's answer. Throws when the reply
 * lists a name it wasn't asked about
 */
export const judgeCasing = async (
  names: string[],
  ask: AskClaude,
): Promise<Map<string, boolean>> => {
  const reply = (await ask(
    `${CASING_INSTRUCTIONS}\n\nNames:\n${JSON.stringify(names, null, 1)}`,
    REPLY_SCHEMA,
  )) as { capitalized: string[] }
  const capitalized = new Set(reply.capitalized)
  const unknown = capitalized.difference(new Set(names))
  if (unknown.size > 0) {
    // A changed name would otherwise record its original as lowercased
    throw new Error(
      `The reply lists names it wasn't asked about: ${[...unknown].join(`, `)}`,
    )
  }
  return new Map(names.map(name => [name, capitalized.has(name)]))
}

const CASING_INSTRUCTIONS = `A daily guessing game about the tree of life puts the English names of groups and species of living things in the middle of sentences, such as "Both are stinging wasps" or "The mystery clade includes honey bees". Each name below is written in sentence case, so its first letter is always capitalized.

List the names whose first word stays capitalized in the middle of a sentence, because it's a proper noun or comes from one: a place, a person, or a people, such as "American crow", "Bourke's parrot", "Old World monkeys", or "Galápagos dove". Leave out names that start with a common word, such as "Honey bees", "Splendid fairywren", or "Red fox". Copy each name you list exactly as given`

const REPLY_SCHEMA = {
  type: `object`,
  properties: {
    capitalized: { type: `array`, items: { type: `string` } },
  },
  required: [`capitalized`],
}
