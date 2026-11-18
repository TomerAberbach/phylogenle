import { join } from 'node:path'

const DATA_DIRECTORY = join(import.meta.dirname, `..`, `data`)

// Downloads and fetched snapshots of outside sources
export const RAW_DIRECTORY = join(DATA_DIRECTORY, `raw`)

// Files the pipeline derives, which later stages read
export const WORK_DIRECTORY = join(DATA_DIRECTORY, `work`)

export const DATED_TREE_PATH = join(RAW_DIRECTORY, `dated-tree.tre`)
export const WIKIDATA_NAMES_PATH = join(RAW_DIRECTORY, `wikidata-names.tsv`)
export const WIKIDATA_TAXA_PATH = join(RAW_DIRECTORY, `wikidata-taxa.tsv`)
export const PAGEVIEWS_PATH = join(RAW_DIRECTORY, `pageviews.tsv`)
export const CANDIDATES_PATH = join(WORK_DIRECTORY, `candidates.json`)

// Committed, so changes to the reviewed names show up in review
export const VERDICTS_PATH = join(DATA_DIRECTORY, `verdicts.json`)

// The game's data, which the app reads. Committed
export const GAME_DATA_PATH = join(DATA_DIRECTORY, `game`, `game.json`)
