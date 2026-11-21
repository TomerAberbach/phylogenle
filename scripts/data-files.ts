import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import type { Candidate } from './candidates.ts'
import type { SuggestedName } from './gaps.ts'
import {
  CANDIDATES_PATH,
  IGNORED_COMMON_NAMES_PATH,
  SUGGESTED_NAMES_PATH,
  TREE_PATCHES_PATH,
  VERDICTS_PATH,
} from './paths.ts'
import type { TreePatch } from './tree-patches.ts'
import type { Verdict } from './verdicts.ts'

/**
 * Reads the file's JSON, or returns `fallback` when it's given and the file is
 * missing
 */
export const readJson = <T>(path: string, fallback?: T): T =>
  fallback !== undefined && !existsSync(path)
    ? fallback
    : (JSON.parse(readFileSync(path, `utf8`)) as T)

/** One value per line, so a change shows up as a small diff */
export const writeJson = (path: string, value: unknown): void => {
  writeFileSync(path, `${JSON.stringify(value, null, 1)}\n`)
}

export const readCandidates = (): Candidate[] =>
  readJson<Candidate[]>(CANDIDATES_PATH)

/** By OTT */
export const readVerdicts = (): Map<number, Verdict> =>
  new Map(
    readJson<Verdict[]>(VERDICTS_PATH, []).map(verdict => [
      verdict.ott,
      verdict,
    ]),
  )

/** In OTT order, so a change shows up as a small diff */
export const writeVerdicts = (verdicts: Map<number, Verdict>): void => {
  writeJson(
    VERDICTS_PATH,
    verdicts
      .values()
      .toArray()
      .sort((first, second) => first.ott - second.ott),
  )
}

export const readSuggestedNames = (): SuggestedName[] =>
  readJson<SuggestedName[]>(SUGGESTED_NAMES_PATH, [])

export const writeSuggestedNames = (names: SuggestedName[]): void => {
  writeJson(SUGGESTED_NAMES_PATH, names)
}

/**
 * An item for a common name, such as "snake", and a taxon Wikidata wrongly
 * gives it as naming
 */
export type IgnoredCommonName = { item: string; taxon: string; reason: string }

export const readIgnoredCommonNames = (): IgnoredCommonName[] =>
  readJson<IgnoredCommonName[]>(IGNORED_COMMON_NAMES_PATH)

export const readTreePatches = (): TreePatch[] =>
  readJson<TreePatch[]>(TREE_PATCHES_PATH)
