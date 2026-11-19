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

export const readCandidates = (): Candidate[] =>
  JSON.parse(readFileSync(CANDIDATES_PATH, `utf8`)) as Candidate[]

// By OTT
export const readVerdicts = (): Map<number, Verdict> =>
  new Map(
    existsSync(VERDICTS_PATH)
      ? (JSON.parse(readFileSync(VERDICTS_PATH, `utf8`)) as Verdict[]).map(
          verdict => [verdict.ott, verdict],
        )
      : [],
  )

// In OTT order, one field per line, so a change shows up as a small diff
export const writeVerdicts = (verdicts: Map<number, Verdict>): void => {
  const sorted = verdicts
    .values()
    .toArray()
    .sort((first, second) => first.ott - second.ott)
  writeFileSync(VERDICTS_PATH, `${JSON.stringify(sorted, null, 1)}\n`)
}

export const readSuggestedNames = (): SuggestedName[] =>
  existsSync(SUGGESTED_NAMES_PATH)
    ? (JSON.parse(
        readFileSync(SUGGESTED_NAMES_PATH, `utf8`),
      ) as SuggestedName[])
    : []

export const writeSuggestedNames = (names: SuggestedName[]): void => {
  writeFileSync(SUGGESTED_NAMES_PATH, `${JSON.stringify(names, null, 1)}\n`)
}

// An item for a common name, such as "snake", and a taxon Wikidata wrongly
// gives it as naming
export type IgnoredCommonName = { item: string; taxon: string; reason: string }

export const readIgnoredCommonNames = (): IgnoredCommonName[] =>
  JSON.parse(
    readFileSync(IGNORED_COMMON_NAMES_PATH, `utf8`),
  ) as IgnoredCommonName[]

export const readTreePatches = (): TreePatch[] =>
  JSON.parse(readFileSync(TREE_PATCHES_PATH, `utf8`)) as TreePatch[]
