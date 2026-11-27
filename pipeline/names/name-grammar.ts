import type { NameForm as GameNameForm } from '../../app/game/game.ts'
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
): string[] => listEnglishNames(verdicts).filter(name => !grammar.has(name))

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

/** The plural and mass names in the game whose members haven't been judged */
export const listNamesWithoutMembers = (
  verdicts: Iterable<Verdict>,
  grammar: ReadonlyMap<string, NameGrammar>,
): string[] =>
  listEnglishNames(verdicts).filter(name => {
    const { form, member } = grammar.get(name) ?? {}
    return (form === `plural` || form === `mass`) && member === undefined
  })

/** Each English Display name of the accepted Verdicts, once */
const listEnglishNames = (verdicts: Iterable<Verdict>): string[] => [
  ...new Set(
    Iterator.from(verdicts)
      .filter(
        (verdict): verdict is AcceptedVerdict =>
          verdict.accept && !isScientificDisplayName(verdict),
      )
      .map(({ displayName }) => displayName),
  ),
]

/**
 * Asks Claude what one member of each name is, and which of the names are mass
 * nouns. Leaves out a name whose member doesn't start with "a" or "an", which a
 * later run asks about again. Throws when the reply misses a name
 */
export const judgeMembers = async (
  names: string[],
  ask: AskClaude,
): Promise<Map<string, { form: NameForm; member: string | null }>> => {
  const reply = (await ask(
    `${MEMBER_INSTRUCTIONS}\n\nNames:\n${JSON.stringify(names, null, 1)}`,
    MEMBER_REPLY_SCHEMA,
  )) as { names: { name: string; member: string; isMass: boolean }[] }
  const judged = new Map(reply.names.map(entry => [entry.name, entry]))
  const missing = names.filter(name => !judged.has(name))
  if (missing.length > 0) {
    throw new Error(`The reply misses names: ${missing.join(`, `)}`)
  }
  const members = new Map<string, { form: NameForm; member: string | null }>()
  for (const name of names) {
    const { member, isMass } = judged.get(name)!
    if (member === `` || /^an? \S/u.test(member)) {
      members.set(name, {
        form: isMass ? `mass` : `plural`,
        member: member || null,
      })
    } else {
      console.warn(`Left out the member of ${name}: ${member}`)
    }
  }
  return members
}

/**
 * How an English Display name reads in the middle of a sentence: whether its
 * first word keeps its capital, as in "American crow", and its form
 */
export type NameGrammar = {
  isCapitalized: boolean
  form: NameForm
  /**
   * What one member of a plural or mass name is, such as "an owl", or null
   * when there's no natural way to say it. Undefined until judged
   */
  member?: string | null
}

/**
 * How a name reads as a noun: a plural for several organisms, such as "Owls",
 * a singular noun for a group as a whole, such as "Beech family", a
 * singular noun for one organism, such as "Lion", or a mass noun, such as
 * "Cotton"
 */
type NameForm = Exclude<GameNameForm, `scientific`>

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

const MEMBER_INSTRUCTIONS = `A daily guessing game about the tree of life says what one organism is, such as "The lion is a mammal". Each name below is a group of living things, written in sentence case. For each, give:
- name: the name, copied exactly
- member: one member of the group, as it reads after "is", with "a" or "an": "Owls" gives "an owl", "Butterflies and moths" gives "a butterfly or moth", "Cartilaginous fishes" gives "a cartilaginous fish", "Grasses" gives "a grass", "Old World monkeys" gives "an Old World monkey". Lowercase every word but proper nouns. For a mass noun, name one plant or animal of it when that's natural, so "Cotton" gives "a cotton plant". Keep the group's meaning exactly, neither wider nor narrower. Leave it empty when no natural phrase exists
- isMass: whether the name is a mass noun that takes "is", such as "Cotton", "Rye", or "Vanilla", and not a plural that takes "are", such as "Owls" or "Deer"`

const MEMBER_REPLY_SCHEMA = {
  type: `object`,
  properties: {
    names: {
      type: `array`,
      items: {
        type: `object`,
        properties: {
          name: { type: `string` },
          member: { type: `string` },
          isMass: { type: `boolean` },
        },
        required: [`name`, `member`, `isMass`],
        additionalProperties: false,
      },
    },
  },
  required: [`names`],
  additionalProperties: false,
}
