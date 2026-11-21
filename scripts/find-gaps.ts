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
import { loadDatedTree } from '../pipeline/load-tree.ts'
import { findMissingGroups, suggestNames } from '../pipeline/names/gaps.ts'
import type { SuggestedName } from '../pipeline/names/gaps.ts'
import { askForWellKnownGroups } from '../pipeline/names/well-known-groups.ts'
import type { WellKnownGroup } from '../pipeline/names/well-known-groups.ts'
import { askClaude } from '../pipeline/sources/claude.ts'
import { readSynonyms } from '../pipeline/tree/taxonomy.ts'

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
    await readSynonyms(SYNONYMS_PATH, new Set(tree.otts)),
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
    writeJson(WELL_KNOWN_GROUPS_PATH, await askForWellKnownGroups(askClaude))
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

await main()
