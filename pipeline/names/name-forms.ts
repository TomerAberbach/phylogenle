import type { AskClaude } from '../sources/claude.ts'

/**
 * Asks the reviewer how each English name reads as a noun, and returns each
 * name's form. Throws when the reply lists a name it wasn't asked about
 */
export const judgeNameForms = async (
  names: string[],
  ask: AskClaude,
): Promise<Map<string, NameForm>> => {
  const reply = (await ask(
    `${FORM_INSTRUCTIONS}\n\nNames:\n${JSON.stringify(names, null, 1)}`,
    REPLY_SCHEMA,
  )) as { collective: string[]; singular: string[] }
  const asked = new Set(names)
  const unknown = [...reply.collective, ...reply.singular].filter(
    name => !asked.has(name),
  )
  if (unknown.length > 0) {
    // A changed name would otherwise record its original as plural
    throw new Error(
      `The reply lists names it wasn't asked about: ${unknown.join(`, `)}`,
    )
  }
  const collective = new Set(reply.collective)
  const singular = new Set(reply.singular)
  return new Map(
    names.map(name => [
      name,
      collective.has(name)
        ? `collective`
        : singular.has(name)
          ? `singular`
          : `plural`,
    ]),
  )
}

/**
 * How a name reads as a noun: a plural for several organisms, such as "Owls",
 * a singular noun for a group as a whole, such as "Beech family", or a
 * singular noun for one organism, such as "Lion"
 */
export type NameForm = `plural` | `collective` | `singular`

const FORM_INSTRUCTIONS = `A daily guessing game about the tree of life puts the English names of groups and species of living things in sentences, such as "Both are stinging wasps", "The mystery clade is one of the owls", or "Both are in the beech family".

Sort the names below into three kinds:
- collective: a singular noun for a group as a whole, which reads after "in the", such as "Beech family", "Wheat tribe", "Cockroach order", or "Pea subfamily"
- singular: a singular noun for one organism, such as "Lion", "Common raven", or "Puna ibis", whose "s" is part of the name
- plural: everything else, a plural noun for several organisms, such as "Owls", "Honey bees", "Deer", or "Sac fungi", and a mass noun, such as "Cotton" or "Rye"

List the collective names and the singular names. Leave out the plural ones. Copy each name you list exactly as given`

const REPLY_SCHEMA = {
  type: `object`,
  properties: {
    collective: { type: `array`, items: { type: `string` } },
    singular: { type: `array`, items: { type: `string` } },
  },
  required: [`collective`, `singular`],
}
