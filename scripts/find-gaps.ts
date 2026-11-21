// Asks Claude for the groups and organisms players would guess, finds those
// that no Guess name in the game's data matches, and suggests each one's
// name for its node in data/suggested-names.json, which the next Candidates
// and review take up. Lists the groups it couldn't place in data/work/gaps.txt.
// Keeps Claude's groups in data/work/well-known-groups.json, so a rerun matches
// the same groups. Delete it to ask again
import { existsSync, writeFileSync } from 'node:fs'
import { readGameData } from '../app/game/game-data-file.server.ts'
import {
  readJson,
  readSuggestedNames,
  writeJson,
  writeSuggestedNames,
} from '../pipeline/files/data-files.ts'
import {
  GAME_DATA_PATH,
  GAPS_PATH,
  SYNONYMS_PATH,
  WELL_KNOWN_GROUPS_PATH,
} from '../pipeline/files/paths.ts'
import { findMissingGroups, suggestNames } from '../pipeline/names/gaps.ts'
import type { SuggestedName, WellKnownGroup } from '../pipeline/names/gaps.ts'
import {
  askClaude,
  runConcurrently,
  withRetries,
} from '../pipeline/sources/claude.ts'
import type { DatedTree } from '../pipeline/tree/dated-tree.ts'
import { loadDatedTree } from '../pipeline/tree/load-tree.ts'
import { forEachSynonym } from '../pipeline/tree/taxonomy.ts'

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

const main = async (): Promise<void> => {
  const groups = await loadWellKnownGroups()
  const game = readGameData(GAME_DATA_PATH)
  const missing = findMissingGroups(groups, [
    ...game.tree.names,
    ...game.aliases.flatMap(([, aliases]) => aliases),
  ])
  const { tree } = await loadDatedTree()
  const previous = readSuggestedNames()
  const { suggestedNames, unmatched } = suggestNames(
    tree,
    dropRepeatedNames(missing, previous),
    Math.max(0, ...previous.map(({ ott }) => ott)),
    await readTreeSynonyms(tree),
  )
  writeSuggestions(previous, suggestedNames)
  writeGaps(unmatched)
  console.log(
    `${missing.length} of ${groups.length} groups are missing. Suggested ${suggestedNames.length} names, and couldn't place ${unmatched.length}, listed in ${GAPS_PATH}`,
  )
}

/** Asks Claude for the groups the first time, and reads the saved ones after */
const loadWellKnownGroups = async (): Promise<WellKnownGroup[]> => {
  if (!existsSync(WELL_KNOWN_GROUPS_PATH)) {
    writeJson(WELL_KNOWN_GROUPS_PATH, await askForAllGroups())
  }
  return readJson<WellKnownGroup[]>(WELL_KNOWN_GROUPS_PATH)
}

/**
 * Drops the groups whose name an earlier group or a previous Suggested name
 * has, since categories can list a group twice
 */
const dropRepeatedNames = (
  groups: WellKnownGroup[],
  previous: SuggestedName[],
): WellKnownGroup[] => {
  const seen = new Set(previous.map(({ name }) => name.toLowerCase()))
  return groups.filter(({ name }) => {
    const key = name.toLowerCase()
    if (seen.has(key)) {
      return false
    }
    seen.add(key)
    return true
  })
}

/** The taxonomy's synonyms of the tree's taxa, by OTT */
const readTreeSynonyms = async (
  tree: DatedTree,
): Promise<Map<number, string[]>> => {
  const treeOtts = new Set(tree.otts)
  const synonyms = new Map<number, string[]>()
  await forEachSynonym(SYNONYMS_PATH, ({ name, ott }) => {
    if (treeOtts.has(ott)) {
      const names = synonyms.get(ott) ?? []
      names.push(name)
      synonyms.set(ott, names)
    }
  })
  return synonyms
}

const writeSuggestions = (
  previous: SuggestedName[],
  suggestedNames: SuggestedName[],
): void => {
  writeSuggestedNames(
    [...previous, ...suggestedNames].sort(
      (first, second) => first.ott - second.ott,
    ),
  )
}

const writeGaps = (unmatched: WellKnownGroup[]): void => {
  writeFileSync(
    GAPS_PATH,
    unmatched
      .map(
        ({ name, scientificNames }) =>
          `${name}\t${scientificNames.join(`, `)}\n`,
      )
      .join(``),
  )
}

const askForGroups = async (category: string): Promise<WellKnownGroup[]> => {
  const reply = (await askClaude(
    `Players of a daily guessing game about the tree of life type the English names of groups of living things and of familiar organisms. List about 120 of ${category} that a typical adult would think to type, at every level from large groups to familiar species and domesticated forms. Only list groups that are clades: every descendant of one ancestor, such as "owls" or "flowering plants", not "fish", "lizards", or "monkeys".

For each, give:
- name: the English name, plural for a group, such as "Owls", and singular for a species, such as "Lion"
- scientificNames: the scientific names that cover exactly it, best first, including common synonyms
- members: two or three living species, by scientific name, from both sides of its oldest split, so their most recent common ancestor is the group's. For a species, give the species itself`,
    GROUPS_SCHEMA,
  )) as { groups: WellKnownGroup[] }
  return reply.groups
}

const askForAllGroups = async (): Promise<WellKnownGroup[]> => {
  const groups: WellKnownGroup[] = []
  await runConcurrently(CATEGORIES, CONCURRENCY, async category => {
    groups.push(...(await withRetries(() => askForGroups(category))))
    console.log(`Listed ${category}`)
  })
  return groups
}

await main()
