import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import {
  readJsonFile,
  writeJsonFile,
} from '../../app/game/game-data-file.server.ts'
import type { SavedAnswerFacts } from '../answer-facts.ts'
import type { AnswerTrial } from '../answer-trials.ts'
import type { SavedExplanation } from '../explanations.ts'
import type { Candidate } from '../names/candidates.ts'
import type { SuggestedName } from '../names/gaps.ts'
import type { Link } from '../names/link-items.ts'
import type { NameGrammar } from '../names/name-grammar.ts'
import type { ReviewedTaxonName } from '../names/reviewed-taxon-names.ts'
import { applyReviewedTaxonNames } from '../names/reviewed-taxon-names.ts'
import { applyVerdictOverrides } from '../names/verdict-overrides.ts'
import type { VerdictOverride } from '../names/verdict-overrides.ts'
import type { AcceptedVerdict, Verdict } from '../names/verdicts.ts'
import type { Statement } from '../sources/query-missing.ts'
import type {
  ItemOtt,
  WikidataCommonName,
  WikidataTaxon,
} from '../sources/wikidata.ts'
import type { TreePatch } from '../tree/tree-patches.ts'
import {
  ANSWER_FACTS_PATH,
  ANSWER_JUDGMENTS_PATH,
  ANSWER_TRIALS_PATH,
  CANDIDATES_PATH,
  EXPLANATIONS_PATH,
  IGNORED_COMMON_NAMES_PATH,
  IGNORED_PHOTOS_PATH,
  NAME_GRAMMAR_PATH,
  OVERRIDE_ANSWERS_PATH,
  PHOTO_LIST_PATH,
  REVIEWED_TAXON_NAMES_PATH,
  SITELINKS_PATH,
  SUGGESTED_NAMES_PATH,
  TREE_PATCHES_PATH,
  VERDICT_OVERRIDES_PATH,
  VERDICTS_PATH,
  WIKIDATA_FETCHED_OTTS_PATH,
  WIKIDATA_LINKS_PATH,
  WIKIDATA_NAMES_PATH,
  WIKIDATA_STATEMENTS_DIRECTORY,
  WIKIDATA_TAXA_PATH,
  WIKIPEDIA_ARTICLES_PATH,
} from './paths.ts'
import { appendTsv, readTsv, removeTsvRows, writeTsv } from './tsv.ts'

export const readCandidates = (): Candidate[] =>
  readJson<Candidate[]>(CANDIDATES_PATH)

/** The Commons files not to show, such as collages */
export const readIgnoredPhotos = (): Set<string> =>
  new Set(
    readJson<{ file: string; reason: string }[]>(IGNORED_PHOTOS_PATH).map(
      ({ file }) => file,
    ),
  )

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
    readOverrideAnswers(),
  )

/** The overrides' marks as Answers that differ from the review's, by OTT */
export const readOverrideAnswers = (): Map<number, boolean> =>
  new Map(readJson<[number, boolean][]>(OVERRIDE_ANSWERS_PATH, []))

/** In OTT order, encrypted */
export const writeOverrideAnswers = (
  answers: ReadonlyMap<number, boolean>,
): void => {
  writeJsonFile(
    OVERRIDE_ANSWERS_PATH,
    [...answers].sort(([first], [second]) => first - second),
  )
}

/**
 * The Verdicts that review and audit wrote, by OTT, with the reviewed
 * scientific names in data/reviewed-taxon-names.json.enc. Throws when
 * data/answer-judgments.json.enc lacks an accepted Verdict's `answer` and `reason`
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

/** Each Answer's Answer facts, by OTT */
export const readAnswerFacts = (): Map<number, SavedAnswerFacts> =>
  new Map(readJson<[number, SavedAnswerFacts][]>(ANSWER_FACTS_PATH, []))

/** In OTT order, encrypted */
export const writeAnswerFacts = (
  facts: ReadonlyMap<number, SavedAnswerFacts>,
): void => {
  writeJsonFile(
    ANSWER_FACTS_PATH,
    [...facts].sort(([first], [second]) => first - second),
  )
}

/** How each possible Answer's trial went, by OTT */
export const readAnswerTrials = (): Map<number, AnswerTrial> =>
  new Map(readJson<[number, AnswerTrial][]>(ANSWER_TRIALS_PATH, []))

/** In OTT order, encrypted */
export const writeAnswerTrials = (
  trials: ReadonlyMap<number, AnswerTrial>,
): void => {
  writeJsonFile(
    ANSWER_TRIALS_PATH,
    [...trials].sort(([first], [second]) => first - second),
  )
}

/** How each judged English Display name reads mid-sentence, by name */
export const readNameGrammar = (): Map<string, NameGrammar> =>
  new Map(
    Object.entries(
      readJson<Record<string, NameGrammar>>(NAME_GRAMMAR_PATH, {}),
    ),
  )

/** Sorted by name, so a change shows up as a small diff */
export const writeNameGrammar = (
  grammar: ReadonlyMap<string, NameGrammar>,
): void => {
  writeJson(
    NAME_GRAMMAR_PATH,
    Object.fromEntries(
      [...grammar].sort(([first], [second]) => first.localeCompare(second)),
    ),
  )
}

/** Each Clade's Explanation, by OTT */
export const readExplanations = (): Map<number, SavedExplanation> =>
  new Map(
    readJson<SavedExplanation[]>(EXPLANATIONS_PATH, []).map(explanation => [
      explanation.ott,
      explanation,
    ]),
  )

/** In OTT order, so a change shows up as a small diff */
export const writeExplanations = (
  explanations: ReadonlyMap<number, SavedExplanation>,
): void => {
  writeJson(
    EXPLANATIONS_PATH,
    explanations
      .values()
      .toArray()
      .sort((first, second) => first.ott - second.ott),
  )
}

/** Each Clade's own Photo file, by Display name, for review */
export const writePhotoList = (
  photos: readonly (readonly [name: string, file: string])[],
): void => {
  writeJson(PHOTO_LIST_PATH, Object.fromEntries(photos))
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

/** In OTT order, encrypted */
export const writeReviewedTaxonNames = (
  names: readonly ReviewedTaxonName[],
): void => {
  writeJsonFile(
    REVIEWED_TAXON_NAMES_PATH,
    names.toSorted((first, second) => first.ott - second.ott),
  )
}

export const readTreePatches = (): TreePatch[] =>
  readJson<TreePatch[]>(TREE_PATCHES_PATH)

/**
 * By OTT, the names each looked-up Candidate tried, joined by `|`, and the
 * article they led to, or an empty string, with its item's sitelinks, or 0
 */
export const readWikipediaArticles = (): Map<
  number,
  { titles: string; article: string; sitelinks: number }
> =>
  new Map(
    existsSync(WIKIPEDIA_ARTICLES_PATH)
      ? readTsv(WIKIPEDIA_ARTICLES_PATH).map(
          ([ott, titles = ``, article = ``, sitelinks = ``]) => [
            Number(ott),
            { titles, article, sitelinks: Number(sitelinks) },
          ],
        )
      : [],
  )

/** The sitelinks of each Candidate's article in {@link readWikipediaArticles} */
export const readArticleSitelinks = (): Map<number, number> =>
  new Map(
    readWikipediaArticles()
      .entries()
      .map(([ott, { sitelinks }]) => [ott, sitelinks]),
  )

/** Each fetched Wikidata item with one of its English common names */
export const readWikidataCommonNames = (): WikidataCommonName[] =>
  existsSync(WIKIDATA_NAMES_PATH)
    ? readTsv(WIKIDATA_NAMES_PATH).map(([item, ott, name]) => ({
        item: item!,
        ott: Number(ott),
        name: name!,
      }))
    : []

/** Adds common names to data/raw/wikidata-names.tsv */
export const appendWikidataCommonNames = (
  names: readonly WikidataCommonName[],
): void => {
  appendTsv(
    WIKIDATA_NAMES_PATH,
    [`item`, `ott`, `name`],
    names.map(({ item, ott, name }) => [item, String(ott), name]),
  )
}

/** Each fetched Wikidata item's details, a row for each OTT it has */
export const readWikidataTaxa = (): WikidataTaxon[] =>
  existsSync(WIKIDATA_TAXA_PATH)
    ? readTsv(WIKIDATA_TAXA_PATH).map(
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
    : []

/** Adds taxa to data/raw/wikidata-taxa.tsv */
export const appendWikidataTaxa = (taxa: readonly WikidataTaxon[]): void => {
  appendTsv(
    WIKIDATA_TAXA_PATH,
    [`item`, `ott`, `label`, `taxonName`, `rank`, `article`, `photo`],
    taxa.map(({ item, ott, label, taxonName, rank, article, photo }) => [
      item,
      String(ott),
      label,
      taxonName,
      rank,
      article,
      photo,
    ]),
  )
}

/**
 * Removes the common names and taxa fetched for the links, so their nodes
 * count as unlinked again
 */
export const removeLinkedRows = (links: readonly ItemOtt[]): void => {
  const linked = new Set(links.map(({ item, ott }) => `${item} ${ott}`))
  for (const path of [WIKIDATA_TAXA_PATH, WIKIDATA_NAMES_PATH]) {
    removeTsvRows(path, ([item, ott]) => linked.has(`${item} ${ott}`))
  }
}

/** The items linked to nodes no item has the OTT of */
export const readWikidataLinks = (): Link[] =>
  existsSync(WIKIDATA_LINKS_PATH)
    ? readTsv(WIKIDATA_LINKS_PATH).map(([item, ott, via]) => ({
        item: item!,
        ott: Number(ott),
        via: via as Link[`via`],
      }))
    : []

export const writeWikidataLinks = (links: readonly Link[]): void => {
  writeTsv(
    WIKIDATA_LINKS_PATH,
    [`item`, `ott`, `via`],
    links.map(({ item, ott, via }) => [item, String(ott), via]),
  )
}

/** The OTTs whose details have been fetched */
export const readFetchedOtts = (): Set<number> =>
  new Set(readOtts(WIKIDATA_FETCHED_OTTS_PATH))

export const appendFetchedOtts = (otts: readonly number[]): void => {
  appendFileSync(WIKIDATA_FETCHED_OTTS_PATH, `${otts.join(`\n`)}\n`)
}

/**
 * The saved answers of one kind of query, by the item or value asked about.
 * One without statements has an empty answer
 */
export const readSavedStatements = (
  cacheName: string,
): Map<string, Statement[]> => {
  const path = statementsPath(cacheName)
  const answers = new Map<string, Statement[]>()
  for (const [key, item, value] of existsSync(path) ? readTsv(path) : []) {
    const statements = answers.get(key!) ?? []
    answers.set(key!, statements)
    if (item) {
      statements.push([item, value!])
    }
  }
  return answers
}

/** Adds answers, by the item or value asked about */
export const appendSavedStatements = (
  cacheName: string,
  answers: ReadonlyMap<string, Statement[]>,
): void => {
  mkdirSync(WIKIDATA_STATEMENTS_DIRECTORY, { recursive: true })
  appendTsv(
    statementsPath(cacheName),
    [`asked`, `item`, `value`],
    [...answers].flatMap(([key, statements]) =>
      statements.length === 0
        ? [[key, ``, ``]]
        : statements.map(([item, value]) => [key, item, value]),
    ),
  )
}

/** Forgets every saved answer, so each is asked for again */
export const deleteSavedStatements = (): void => {
  rmSync(WIKIDATA_STATEMENTS_DIRECTORY, { recursive: true, force: true })
}

const statementsPath = (cacheName: string): string =>
  join(WIKIDATA_STATEMENTS_DIRECTORY, `${cacheName}.tsv`)

/** Reads a file of one OTT per line, or none when it's missing */
const readOtts = (path: string): number[] =>
  existsSync(path)
    ? readFileSync(path, `utf8`)
        .split(`\n`)
        .filter(line => line !== ``)
        .map(Number)
    : []

/** How many Wikimedia sites have a page on each Wikidata item, by item */
export const readSitelinks = (): Map<string, number> =>
  new Map(
    existsSync(SITELINKS_PATH)
      ? readTsv(SITELINKS_PATH).map(([item, count]) => [item!, Number(count)])
      : [],
  )

/** Adds the sitelinks of items to data/raw/sitelinks.tsv */
export const appendSitelinks = (
  sitelinks: ReadonlyMap<string, number>,
): void => {
  appendTsv(
    SITELINKS_PATH,
    [`item`, `sitelinks`],
    [...sitelinks].map(([item, count]) => [item, String(count)]),
  )
}

/**
 * Reads the file's JSON, decrypting it when its name ends in `.enc`, or returns `fallback` when it's given and the file is
 * missing
 */
export const readJson = <T>(path: string, fallback?: T): T =>
  fallback === undefined || existsSync(path)
    ? (readJsonFile(path) as T)
    : fallback

/** One value per line, so a change shows up as a small diff */
export const writeJson = (path: string, value: unknown): void => {
  writeFileSync(path, `${JSON.stringify(value, null, 1)}\n`)
}

/** The encrypted part of each accepted Verdict, by OTT */
const readAnswerJudgments = (): Map<number, AnswerJudgment> =>
  new Map(
    readJson<AnswerJudgment[]>(ANSWER_JUDGMENTS_PATH, []).map(judgment => [
      judgment.ott,
      judgment,
    ]),
  )

/** What an accepted Verdict keeps encrypted */
type AnswerJudgment = Pick<AcceptedVerdict, `ott` | `answer` | `reason`>

/** A Verdict as data/verdicts.json stores it */
type ShownVerdict =
  Exclude<Verdict, AcceptedVerdict> | Omit<AcceptedVerdict, `answer` | `reason`>
