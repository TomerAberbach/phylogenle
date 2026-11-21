import { chunk } from '../sources/chunk.ts'
import type { AskClaude } from '../sources/claude.ts'
import { runConcurrently, withRetries } from '../sources/claude.ts'

/**
 * Asks Claude, through `ask`, for the groups and organisms players would guess
 * in each category
 */
export const askForWellKnownGroups = async (
  ask: AskClaude,
): Promise<WellKnownGroup[]> => {
  const groups: WellKnownGroup[] = []
  await runConcurrently(CATEGORIES, async category => {
    groups.push(...(await withRetries(() => askForGroups(category, ask))))
    console.log(`Listed ${category}`)
  })
  return groups
}

/**
 * Asks Claude, through `ask`, for the groups players would guess while closing
 * in on each Clade: its close relatives and the named groups that hold it.
 * `onBatch` receives each batch's groups with the OTTs of the Clades it asked
 * about, so the caller can save them as they come
 */
export const askForNearbyGroups = async (
  clades: NearbyQuery[],
  ask: AskClaude,
  onBatch: (otts: number[], groups: WellKnownGroup[]) => void,
): Promise<void> => {
  const batches = chunk(clades, NEARBY_BATCH_SIZE)
  let done = 0
  await runConcurrently(batches, async batch => {
    const groups = await withRetries(() => askForNearby(batch, ask))
    onBatch(
      batch.map(({ ott }) => ott),
      groups,
    )
    done++
    console.log(`Listed the groups near ${done} of ${batches.length} batches`)
  })
}

/** A Clade to ask about, by its Display name and scientific name */
export type NearbyQuery = { ott: number; name: string; taxonName: string }

const askForNearby = async (
  clades: NearbyQuery[],
  ask: AskClaude,
): Promise<WellKnownGroup[]> => {
  const reply = (await ask(
    `Players of a daily guessing game about the tree of life close in on a hidden clade by typing the English names of its relatives. For each clade below, list the groups and organisms a typical adult might type while closing in on it: its closest relatives, such as its sister groups and other well-known members of its family or order, and the named groups that hold it, up to its class. Include groups a curious adult may know though most don't, such as orchid bees beside stingless bees. List about 5 to 10 for each clade, and leave out any whose English name you'd have to make up. Only list groups that are clades: every descendant of one ancestor, such as "owls" or "flowering plants", not "fish", "lizards", or "monkeys".

For each, give:
- name: the English name, plural for a group, such as "Owls", and singular for a species, such as "Lion"
- scientificNames: the scientific names that cover exactly it, best first, including common synonyms
- members: two or three living species, by scientific name, from both sides of its oldest split, so their most recent common ancestor is the group's. For a species, give the species itself

Clades:
${clades.map(({ name, taxonName }) => `- ${name}${taxonName ? ` (${taxonName})` : ``}`).join(`\n`)}`,
    GROUPS_SCHEMA,
  )) as { groups: WellKnownGroup[] }
  return reply.groups
}

/** How many Clades each call to Claude asks about */
const NEARBY_BATCH_SIZE = 25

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

const askForGroups = async (
  category: string,
  ask: AskClaude,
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
