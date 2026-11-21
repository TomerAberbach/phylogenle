// Asks Claude for the groups and organisms players would guess, and for the
// groups near each well-known Clade in the game's data and each Answer, finds
// those that no Guess name matches, and suggests each one's name for its node
// in data/suggested-names.json, which the next Candidates and review take up.
// Lists the groups it couldn't place in data/work/gaps.txt. Keeps Claude's
// groups in data/work/well-known-groups.json and data/work/nearby-groups.json,
// so a rerun matches the same groups and asks only about Clades new to the
// game. Asking about every well-known Clade, and not only the Answers, keeps
// the Suggested names from pointing to the Answers. Delete a file to ask again
import { existsSync, writeFileSync } from 'node:fs'
import { readGameData } from '../app/game/game-data-file.server.ts'
import type { GameData } from '../app/game/game.ts'
import {
  readCandidates,
  readJson,
  readSuggestedNames,
  writeJson,
  writeSuggestedNames,
} from '../pipeline/files/data-files.ts'
import {
  GAME_DATA_PATH,
  GAPS_PATH,
  NEARBY_GROUPS_PATH,
  SYNONYMS_PATH,
  WELL_KNOWN_GROUPS_PATH,
} from '../pipeline/files/paths.ts'
import { loadDatedTree } from '../pipeline/load-tree.ts'
import {
  findMissingGroups,
  isMadeUpName,
  suggestNames,
} from '../pipeline/names/gaps.ts'
import type { SuggestedName } from '../pipeline/names/gaps.ts'
import {
  askForNearbyGroups,
  askForWellKnownGroups,
} from '../pipeline/names/well-known-groups.ts'
import type {
  NearbyQuery,
  WellKnownGroup,
} from '../pipeline/names/well-known-groups.ts'
import { askClaude } from '../pipeline/sources/claude.ts'
import { readSynonyms } from '../pipeline/tree/taxonomy.ts'

const main = async (): Promise<void> => {
  const game = readGameData(GAME_DATA_PATH)
  const groups = [
    ...(await loadWellKnownGroups()),
    ...(await loadNearbyGroups(game)),
  ]
  const missing = findMissingGroups(groups, [
    ...game.tree.names,
    ...game.aliases.flatMap(([, aliases]) => aliases),
  ])
  const tree = await loadDatedTree()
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
 * Asks Claude for the groups near each Clade it hasn't asked about: every
 * Clade of the game's data with at least `MIN_NEARBY_SITELINKS`, and every
 * Answer. Saves after each batch, so an interrupted run picks up where it
 * stopped
 */
const loadNearbyGroups = async (game: GameData): Promise<WellKnownGroup[]> => {
  const saved = readJson<Record<string, WellKnownGroup[]>>(
    NEARBY_GROUPS_PATH,
    {},
  )
  const candidatesByOtt = new Map(
    readCandidates().map(candidate => [candidate.ott, candidate]),
  )
  const answers = new Set(game.answers.map(({ ott }) => ott))
  const queries = game.tree.otts
    .map((ott, node): NearbyQuery => {
      const taxonName = candidatesByOtt.get(ott)?.taxonName ?? ``
      return {
        ott,
        name: game.tree.names[node]!,
        taxonName: isMadeUpName(taxonName) ? `` : taxonName,
      }
    })
    .filter(
      ({ ott }) =>
        ott &&
        !(ott in saved) &&
        (answers.has(ott) ||
          (candidatesByOtt.get(ott)?.sitelinks ?? 0) >= MIN_NEARBY_SITELINKS),
    )
  await askForNearbyGroups(queries, askClaude, (otts, groups) => {
    // Claude's reply covers the batch, so the groups go with its first Clade
    for (const [index, ott] of otts.entries()) {
      saved[ott] = index === 0 ? groups : []
    }
    writeJson(NEARBY_GROUPS_PATH, saved)
  })
  return Object.values(saved).flat()
}

/** The fewest Wikimedia sites covering a Clade that gets its nearby groups */
const MIN_NEARBY_SITELINKS = 40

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
