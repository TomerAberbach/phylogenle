// Asks Claude for the groups and organisms players would guess, finds those
// that no Guess name in data/game/game.json matches, and suggests each one's
// name for its node in data/suggested-names.json, which the next Candidates
// and review take up. Lists the groups it couldn't place in data/work/gaps.txt
import { readFileSync, writeFileSync } from 'node:fs'
import type { GameData } from '../app/game.ts'
import { askClaude, runConcurrently, withRetries } from './claude.ts'
import { readSuggestedNames, writeSuggestedNames } from './data-files.ts'
import { findMissingGroups, suggestNames } from './gaps.ts'
import type { SuggestedName, WellKnownGroup } from './gaps.ts'
import { loadDatedTree } from './load-tree.ts'
import { GAME_DATA_PATH, GAPS_PATH } from './paths.ts'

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

const groups: WellKnownGroup[] = []
await runConcurrently(CATEGORIES, CONCURRENCY, async category => {
  groups.push(...(await withRetries(() => askForGroups(category))))
  console.log(`Listed ${category}`)
})

const game = JSON.parse(readFileSync(GAME_DATA_PATH, `utf8`)) as GameData
const missing = findMissingGroups(groups, [
  ...game.tree.names,
  ...game.aliases.flatMap(([, aliases]) => aliases),
])
// Categories can list a group twice
const distinctByName = (names: SuggestedName[]): SuggestedName[] => {
  const seen = new Set<string>()
  return names.filter(({ name }) => {
    const key = name.toLowerCase()
    if (seen.has(key)) {
      return false
    }
    seen.add(key)
    return true
  })
}

const previous = readSuggestedNames()
const suggestedNames = new Set(previous.map(({ name }) => name.toLowerCase()))
const { suggestions, unmatched } = suggestNames(
  (await loadDatedTree()).tree,
  missing.filter(({ name }) => !suggestedNames.has(name.toLowerCase())),
  Math.max(0, ...previous.map(({ ott }) => ott)),
)
writeSuggestedNames(
  [...previous, ...distinctByName(suggestions)].sort(
    (first, second) => first.ott - second.ott,
  ),
)
writeFileSync(
  GAPS_PATH,
  unmatched
    .map(
      ({ name, scientificNames }) => `${name}\t${scientificNames.join(`, `)}\n`,
    )
    .join(``),
)
console.log(
  `${missing.length} of ${groups.length} groups are missing. Suggested ${suggestions.length} names, and couldn't place ${unmatched.length}, listed in ${GAPS_PATH}`,
)
