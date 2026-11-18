// Builds data/game/game.json.enc, which the app serves, from the accepted
// Verdicts in data/verdicts.json, encrypted with GAME_DATA_KEY
import { randomInt } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { readGameData, writeGameData } from '../app/game-data-file.server.ts'
import { readCandidates, readVerdicts } from './data-files.ts'
import { buildGameData } from './game-data.ts'
import { loadDatedTree } from './load-tree.ts'
import { GAME_DATA_PATH } from './paths.ts'

const data = buildGameData({
  tree: (await loadDatedTree()).tree,
  candidates: readCandidates(),
  verdicts: readVerdicts().values().toArray(),
  // Puzzles already played keep their Answers
  previous: existsSync(GAME_DATA_PATH)
    ? readGameData(GAME_DATA_PATH)
    : undefined,
  seed: randomInt(2 ** 32),
})
mkdirSync(dirname(GAME_DATA_PATH), { recursive: true })
writeGameData(GAME_DATA_PATH, data)
console.log(
  `Saved ${data.tree.otts.filter(Boolean).length} clades in a tree of ${data.tree.parents.length} nodes, with ${data.answers.length} answers`,
)
