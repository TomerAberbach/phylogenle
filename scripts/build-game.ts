// Builds data/game/game.json.enc, which the app serves, from the accepted
// Verdicts in data/verdicts.json, encrypted with GAME_DATA_KEY
import { randomInt } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { readGameData, writeGameData } from '../app/game-data-file.server.ts'
import { newestPuzzleNumber } from '../app/puzzles.ts'
import {
  readCandidates,
  readVerdicts,
  readWikipediaArticles,
} from './data-files.ts'
import { buildGameData } from './game-data.ts'
import { loadDatedTree } from './load-tree.ts'
import { GAME_DATA_PATH } from './paths.ts'

/**
 * Days within which to deploy the data. Until then the deployed data serves
 * Puzzles, so their Answers stay as they were
 */
const DEPLOY_MARGIN = 30

const data = buildGameData({
  tree: (await loadDatedTree()).tree,
  candidates: readCandidates(),
  verdicts: readVerdicts().values().toArray(),
  articles: new Map(
    readWikipediaArticles()
      .entries()
      .filter(([, { article }]) => article)
      .map(([ott, { article }]) => [ott, article]),
  ),
  previous: existsSync(GAME_DATA_PATH)
    ? readGameData(GAME_DATA_PATH)
    : undefined,
  keepThrough: newestPuzzleNumber(new Date()) + DEPLOY_MARGIN,
  randomInt,
})
mkdirSync(dirname(GAME_DATA_PATH), { recursive: true })
writeGameData(GAME_DATA_PATH, data)
console.log(
  `Saved ${data.tree.otts.filter(Boolean).length} clades in a tree of ${data.tree.parents.length} nodes, with ${data.answers.length} Answers scheduled through Puzzle ${data.schedule.length}`,
)
