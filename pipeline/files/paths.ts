import { join } from 'node:path'

const DATA_DIRECTORY = join(import.meta.dirname, `..`, `..`, `data`)

/** Downloads and fetched snapshots of outside sources */
export const RAW_DIRECTORY = join(DATA_DIRECTORY, `raw`)

/** Files the pipeline derives, which later stages read */
export const WORK_DIRECTORY = join(DATA_DIRECTORY, `work`)

export const DATED_TREE_PATH = join(RAW_DIRECTORY, `dated-tree.tre`)
export const BROKEN_TAXA_PATH = join(RAW_DIRECTORY, `broken-taxa.json`)
export const SYNTHESIS_TREE_PATH = join(RAW_DIRECTORY, `synthesis-tree.tre`)
export const TAXONOMY_ARCHIVE_PATH = join(RAW_DIRECTORY, `taxonomy.tgz`)
export const TAXONOMY_PATH = join(RAW_DIRECTORY, `taxonomy.tsv`)
export const SYNONYMS_PATH = join(RAW_DIRECTORY, `synonyms.tsv`)
/** Wikidata's saved answers to queries for statements, a file for each kind */
export const WIKIDATA_STATEMENTS_DIRECTORY = join(
  RAW_DIRECTORY,
  `wikidata-statements`,
)
export const WIKIDATA_NAMES_PATH = join(RAW_DIRECTORY, `wikidata-names.tsv`)
export const WIKIDATA_TAXA_PATH = join(RAW_DIRECTORY, `wikidata-taxa.tsv`)
export const WIKIDATA_FETCHED_OTTS_PATH = join(
  RAW_DIRECTORY,
  `wikidata-fetched-otts.txt`,
)
export const SITELINKS_PATH = join(RAW_DIRECTORY, `sitelinks.tsv`)
/**
 * The English Wikipedia article each accepted Candidate without one leads to
 * by name, or none, with the names tried
 */
export const WIKIPEDIA_ARTICLES_PATH = join(
  RAW_DIRECTORY,
  `wikipedia-articles.tsv`,
)
/**
 * Wikidata items that lack an OTT, each linked to one through another
 * taxonomy's ID or a taxon it's the common name of
 */
export const WIKIDATA_LINKS_PATH = join(RAW_DIRECTORY, `wikidata-links.tsv`)
/** The Well-known groups the last search for Gaps couldn't place on the tree */
export const GAPS_PATH = join(WORK_DIRECTORY, `gaps.txt`)
/** The groups and organisms Claude expects players to guess */
export const WELL_KNOWN_GROUPS_PATH = join(
  WORK_DIRECTORY,
  `well-known-groups.json`,
)
/**
 * The groups players would guess near each well-known Clade, by the Clade's
 * OTT, which Claude listed
 */
export const NEARBY_GROUPS_PATH = join(WORK_DIRECTORY, `nearby-groups.json`)
export const CANDIDATES_PATH = join(WORK_DIRECTORY, `candidates.json`)
export const BROKEN_TAXA_PLACEMENTS_PATH = join(
  WORK_DIRECTORY,
  `broken-taxon-placements.json`,
)

/**
 * Committed, so changes to the reviewed names show up in review. Leaves out
 * what would tell the Answer pool apart: each accepted Verdict's `answer` and
 * `reason`
 */
export const VERDICTS_PATH = join(DATA_DIRECTORY, `verdicts.json`)

/**
 * Each accepted Verdict's `answer` and `reason`, committed but encrypted with
 * GAME_DATA_KEY
 */
export const ANSWER_JUDGMENTS_PATH = join(
  DATA_DIRECTORY,
  `answer-judgments.json.enc`,
)

/**
 * Each Answer's Answer facts, committed but encrypted with GAME_DATA_KEY,
 * since they'd tell the Answer pool apart
 */
export const ANSWER_FACTS_PATH = join(DATA_DIRECTORY, `answer-facts.json.enc`)

/**
 * How each possible Answer's trial went, committed but encrypted with
 * GAME_DATA_KEY, since it would tell the Answer pool apart
 */
export const ANSWER_TRIALS_PATH = join(DATA_DIRECTORY, `answer-trials.json.enc`)

/**
 * How each English Display name reads in the middle of a sentence: whether it
 * keeps its first capital, as one starting with a proper noun does, and
 * whether it's plural, collective, or singular. Committed, so Claude's
 * judgments show up in review
 */
export const NAME_GRAMMAR_PATH = join(DATA_DIRECTORY, `name-grammar.json`)

/** Each Clade's Explanation. Committed, so Claude's text shows up in review */
export const EXPLANATIONS_PATH = join(DATA_DIRECTORY, `explanations.json`)

/** Committed, so the names Claude suggested show up in review */
export const SUGGESTED_NAMES_PATH = join(DATA_DIRECTORY, `suggested-names.json`)

/**
 * Changes to the Dated tree for taxa it lacks or labels as others. Committed,
 * so each change and its source show up in review
 */
export const TREE_PATCHES_PATH = join(DATA_DIRECTORY, `tree-patches.json`)

/**
 * Wikidata common-name statements to ignore, each an item for a common name
 * and a taxon it wrongly names. Committed, so each override shows up in review
 */
export const IGNORED_COMMON_NAMES_PATH = join(
  DATA_DIRECTORY,
  `ignored-common-names.json`,
)

/**
 * Photos not to show, such as collages. Committed, so each one's reason shows
 * up in review
 */
export const IGNORED_PHOTOS_PATH = join(DATA_DIRECTORY, `ignored-photos.json`)

/**
 * The Verdicts decided by hand, which replace the review's and the audit's.
 * Committed, so each override and its reason show up in review
 */
export const VERDICT_OVERRIDES_PATH = join(
  DATA_DIRECTORY,
  `verdict-overrides.json`,
)

/**
 * The Verdict overrides' marks as Answers that differ from the review's,
 * committed but encrypted with GAME_DATA_KEY, since they'd tell the Answer pool
 * apart
 */
export const OVERRIDE_ANSWERS_PATH = join(
  DATA_DIRECTORY,
  `override-answers.json.enc`,
)

/**
 * Each Clade's own Photo. Committed, so a changed file name shows up in review,
 * since anyone can edit Wikidata
 */
export const PHOTO_LIST_PATH = join(DATA_DIRECTORY, `photos.json`)

/**
 * The scientific name and rank of each Clade whose Wikidata name differed from
 * the Dated tree's. Committed, so each name and its reason show up in review
 */
export const REVIEWED_TAXON_NAMES_PATH = join(
  DATA_DIRECTORY,
  `reviewed-taxon-names.json`,
)

/**
 * The game's data, which the app reads. Committed, encrypted with
 * GAME_DATA_KEY, since it holds the Answer schedule
 */
export const GAME_DATA_PATH = join(DATA_DIRECTORY, `game`, `game.json.enc`)
