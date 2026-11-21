import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import {
  readJsonFile,
  writeJsonFile,
} from '../../app/game/game-data-file.server.ts'
import type { Candidate, WikidataTaxon } from '../names/candidates.ts'
import type { SuggestedName } from '../names/gaps.ts'
import type { NameForm } from '../names/name-forms.ts'
import type { ReviewedTaxonName } from '../names/reviewed-taxon-names.ts'
import { applyReviewedTaxonNames } from '../names/reviewed-taxon-names.ts'
import { applyVerdictOverrides } from '../names/verdict-overrides.ts'
import type { VerdictOverride } from '../names/verdict-overrides.ts'
import type { AcceptedVerdict, Verdict } from '../names/verdicts.ts'
import type { TreePatch } from '../tree/tree-patches.ts'
import {
  ANSWER_JUDGMENTS_PATH,
  CANDIDATES_PATH,
  CASING_PATH,
  IGNORED_COMMON_NAMES_PATH,
  NAME_FORMS_PATH,
  REVIEWED_TAXON_NAMES_PATH,
  SITELINKS_PATH,
  SUGGESTED_NAMES_PATH,
  TREE_PATCHES_PATH,
  VERDICT_OVERRIDES_PATH,
  VERDICTS_PATH,
  WIKIDATA_NAMES_PATH,
  WIKIDATA_TAXA_PATH,
  WIKIPEDIA_ARTICLES_PATH,
} from './paths.ts'
import { readTsv } from './tsv.ts'

export const readCandidates = (): Candidate[] =>
  readJson<Candidate[]>(CANDIDATES_PATH)

/** As compact JSON, since the file is too large to review */
export const writeCandidates = (candidates: Candidate[]): void => {
  writeJsonFile(CANDIDATES_PATH, candidates)
}

/**
 * The Verdicts the game uses, by OTT: the stored ones with the overrides in
 * data/verdict-overrides.json applied. A step that writes Verdicts reads
 * `readStoredVerdicts` instead, so no override gets stored
 */
export const readVerdicts = (): Map<number, Verdict> =>
  applyVerdictOverrides(
    readStoredVerdicts(),
    readJson<VerdictOverride[]>(VERDICT_OVERRIDES_PATH, []),
  )

/**
 * The Verdicts that review and audit wrote, by OTT, with the reviewed
 * scientific names in data/reviewed-taxon-names.json. Throws when the
 * encrypted file lacks an accepted Verdict's `answer` and `reason`
 */
export const readStoredVerdicts = (): Map<number, Verdict> => {
  const judgments = readAnswerJudgments()
  const verdicts = new Map(
    readJson<ShownVerdict[]>(VERDICTS_PATH, []).map(
      (verdict): [number, Verdict] => {
        if (!verdict.accept) {
          return [verdict.ott, verdict]
        }
        const judgment = judgments.get(verdict.ott)
        if (!judgment) {
          throw new Error(
            `${ANSWER_JUDGMENTS_PATH} lacks the accepted Verdict of OTT ${verdict.ott}`,
          )
        }
        return [verdict.ott, { ...verdict, ...judgment }]
      },
    ),
  )
  return applyReviewedTaxonNames(verdicts, readReviewedTaxonNames())
}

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
    sorted.map((verdict): ShownVerdict => {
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

/**
 * Whether each judged Display name keeps its first capital in the middle of a
 * sentence, by name
 */
export const readCasing = (): Map<string, boolean> =>
  new Map(Object.entries(readJson<Record<string, boolean>>(CASING_PATH, {})))

/** Sorted by name, so a change shows up as a small diff */
export const writeCasing = (casing: ReadonlyMap<string, boolean>): void => {
  writeJson(
    CASING_PATH,
    Object.fromEntries(
      [...casing].sort(([first], [second]) => first.localeCompare(second)),
    ),
  )
}

/** How each judged Display name reads as a noun, by name */
export const readNameForms = (): Map<string, NameForm> =>
  new Map(
    Object.entries(readJson<Record<string, NameForm>>(NAME_FORMS_PATH, {})),
  )

/** Sorted by name, so a change shows up as a small diff */
export const writeNameForms = (forms: ReadonlyMap<string, NameForm>): void => {
  writeJson(
    NAME_FORMS_PATH,
    Object.fromEntries(
      [...forms].sort(([first], [second]) => first.localeCompare(second)),
    ),
  )
}

export const readSuggestedNames = (): SuggestedName[] =>
  readJson<SuggestedName[]>(SUGGESTED_NAMES_PATH, [])

export const writeSuggestedNames = (names: SuggestedName[]): void => {
  writeJson(SUGGESTED_NAMES_PATH, names)
}

export const readIgnoredCommonNames = (): IgnoredCommonName[] =>
  readJson<IgnoredCommonName[]>(IGNORED_COMMON_NAMES_PATH)

/**
 * An item for a common name, such as "snake", and a taxon Wikidata wrongly
 * gives it as naming
 */
export type IgnoredCommonName = { item: string; taxon: string; reason: string }

export const readReviewedTaxonNames = (): ReviewedTaxonName[] =>
  readJson<ReviewedTaxonName[]>(REVIEWED_TAXON_NAMES_PATH, [])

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

/** The encrypted part of each accepted Verdict, by OTT */
const readAnswerJudgments = (): Map<number, AnswerJudgment> =>
  new Map(
    (existsSync(ANSWER_JUDGMENTS_PATH)
      ? (readJsonFile(ANSWER_JUDGMENTS_PATH) as AnswerJudgment[])
      : []
    ).map(judgment => [judgment.ott, judgment]),
  )

/** What an accepted Verdict keeps encrypted */
type AnswerJudgment = Pick<AcceptedVerdict, `ott` | `answer` | `reason`>

/** A Verdict as data/verdicts.json stores it */
type ShownVerdict =
  Exclude<Verdict, AcceptedVerdict> | Omit<AcceptedVerdict, `answer` | `reason`>
