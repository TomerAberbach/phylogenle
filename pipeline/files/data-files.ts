import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import {
  readJsonFile,
  writeJsonFile,
} from '../../app/game/game-data-file.server.ts'
import type { Candidate, WikidataTaxon } from '../names/candidates.ts'
import type { SuggestedName } from '../names/gaps.ts'
import type { AcceptedVerdict, Verdict } from '../names/verdicts.ts'
import type { TreePatch } from '../tree/tree-patches.ts'
import {
  ANSWER_JUDGMENTS_PATH,
  CANDIDATES_PATH,
  IGNORED_COMMON_NAMES_PATH,
  SITELINKS_PATH,
  SUGGESTED_NAMES_PATH,
  TREE_PATCHES_PATH,
  VERDICTS_PATH,
  WIKIDATA_NAMES_PATH,
  WIKIDATA_TAXA_PATH,
  WIKIPEDIA_ARTICLES_PATH,
} from './paths.ts'
import { readTsv } from './tsv.ts'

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

/** What an accepted Verdict keeps encrypted */
type AnswerJudgment = Pick<AcceptedVerdict, `ott` | `answer` | `reason`>

/** By OTT */
export const readVerdicts = (): Map<number, Verdict> => {
  const judgments = readAnswerJudgments()
  return new Map(
    readJson<Verdict[]>(VERDICTS_PATH, []).map(verdict => [
      verdict.ott,
      verdict.accept ? { ...verdict, ...judgments.get(verdict.ott) } : verdict,
    ]),
  )
}

/** The encrypted part of each accepted Verdict, by OTT */
const readAnswerJudgments = (): Map<number, AnswerJudgment> =>
  new Map(
    (existsSync(ANSWER_JUDGMENTS_PATH)
      ? (readJsonFile(ANSWER_JUDGMENTS_PATH) as AnswerJudgment[])
      : []
    ).map(judgment => [judgment.ott, judgment]),
  )

/**
 * In OTT order, so a change shows up as a small diff. Each accepted Verdict's
 * `answer` and `reason` go to the encrypted file
 */
export const writeVerdicts = (verdicts: Map<number, Verdict>): void => {
  const sorted = verdicts
    .values()
    .toArray()
    .sort((first, second) => first.ott - second.ott)
  writeJson(
    VERDICTS_PATH,
    sorted.map(verdict => {
      if (!verdict.accept) {
        return verdict
      }
      const { answer: _answer, reason: _reason, ...shown } = verdict
      return shown
    }),
  )
  writeJsonFile(
    ANSWER_JUDGMENTS_PATH,
    sorted
      .filter((verdict): verdict is AcceptedVerdict => verdict.accept)
      .map(({ ott, answer, reason }): AnswerJudgment => ({
        ott,
        answer,
        reason,
      })),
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

/**
 * By OTT, the names each looked-up Candidate tried, joined by `|`, and the
 * article they led to, or an empty string
 */
export const readWikipediaArticles = (): Map<
  number,
  { titles: string; article: string }
> =>
  new Map(
    existsSync(WIKIPEDIA_ARTICLES_PATH)
      ? readTsv(WIKIPEDIA_ARTICLES_PATH).map(
          ([ott, titles = ``, article = ``]) => [
            Number(ott),
            { titles, article },
          ],
        )
      : [],
  )

/** Each fetched Wikidata item with one of its English common names */
export const readWikidataCommonNames = (): { item: string; name: string }[] =>
  readTsv(WIKIDATA_NAMES_PATH).map(([item, , name]) => ({
    item: item!,
    name: name!,
  }))

/** Each fetched Wikidata item's details, a row for each OTT it has */
export const readWikidataTaxa = (): WikidataTaxon[] =>
  readTsv(WIKIDATA_TAXA_PATH).map(
    ([item, ott, label, taxonName, rank, article, photo]) => ({
      item: item!,
      ott: Number(ott),
      label: label!,
      taxonName: taxonName!,
      rank: rank!,
      article: article!,
      photo: photo!,
    }),
  )

/** How many Wikimedia sites have a page on each Wikidata item, by item */
export const readSitelinks = (): Map<string, number> =>
  new Map(
    readTsv(SITELINKS_PATH).map(([item, count]) => [item!, Number(count)]),
  )
