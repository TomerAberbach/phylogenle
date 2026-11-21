import { runConcurrently, withRetries } from '../sources/claude.ts'
import type { Reviewer } from './verdicts.ts'

/**
 * Asks Claude, through `ask`, for the groups and organisms players would guess
 * in each category
 */
export const askForWellKnownGroups = async (
  ask: Reviewer,
): Promise<WellKnownGroup[]> => {
  const groups: WellKnownGroup[] = []
  await runConcurrently(CATEGORIES, CONCURRENCY, async category => {
    groups.push(...(await withRetries(() => askForGroups(category, ask))))
    console.log(`Listed ${category}`)
  })
  return groups
}

/** What to ask Claude for, one category at a time */
const CATEGORIES = [
  `mammals`,
  `birds`,
  `reptiles, amphibians, and fish`,
  `insects, spiders, crustaceans, and other arthropods`,
  `mollusks, worms, jellyfish, corals, sponges, and other invertebrates`,
  `trees, flowers, crops, grasses, ferns, mosses, and other plants`,
  `fungi, algae, protists, bacteria, and archaea`,
  `large groups across the tree of life, from domains to orders, such as vertebrates, flowering plants, or beetles`,
]

const CONCURRENCY = 4

const askForGroups = async (
  category: string,
  ask: Reviewer,
): Promise<WellKnownGroup[]> => {
  const reply = (await ask(
    `Players of a daily guessing game about the tree of life type the English names of groups of living things and of familiar organisms. List about 120 of ${category} that a typical adult would think to type, at every level from large groups to familiar species and domesticated forms. Only list groups that are clades: every descendant of one ancestor, such as "owls" or "flowering plants", not "fish", "lizards", or "monkeys".

For each, give:
- name: the English name, plural for a group, such as "Owls", and singular for a species, such as "Lion"
- scientificNames: the scientific names that cover exactly it, best first, including common synonyms
- members: two or three living species, by scientific name, from both sides of its oldest split, so their most recent common ancestor is the group's. For a species, give the species itself`,
    GROUPS_SCHEMA,
  )) as { groups: WellKnownGroup[] }
  return reply.groups
}

/** The shape of Claude's reply */
const GROUPS_SCHEMA = {
  type: `object`,
  properties: {
    groups: {
      type: `array`,
      items: {
        type: `object`,
        properties: {
          name: { type: `string` },
          scientificNames: { type: `array`, items: { type: `string` } },
          members: { type: `array`, items: { type: `string` } },
        },
        required: [`name`, `scientificNames`, `members`],
        additionalProperties: false,
      },
    },
  },
  required: [`groups`],
  additionalProperties: false,
}

/**
 * A group or organism players would guess, with the scientific names that
 * cover it, best first, and species from both sides of its oldest split,
 * whose most recent common ancestor is the group
 */
export type WellKnownGroup = {
  name: string
  scientificNames: string[]
  members: string[]
}
