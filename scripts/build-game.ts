// Builds data/game/game.json, which the app serves, from the accepted
// Verdicts in data/verdicts.json
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { GameData } from '../app/game.ts'
import type { Candidate } from './candidates.ts'
import { buildGameData } from './game-data.ts'
import { loadDatedTree } from './load-tree.ts'
import { CANDIDATES_PATH, GAME_DATA_PATH, VERDICTS_PATH } from './paths.ts'
import type { Verdict } from './verdicts.ts'

const data = buildGameData({
  tree: (await loadDatedTree()).tree,
  candidates: JSON.parse(readFileSync(CANDIDATES_PATH, `utf8`)) as Candidate[],
  verdicts: JSON.parse(readFileSync(VERDICTS_PATH, `utf8`)) as Verdict[],
  // Puzzles already played keep their Answers
  previousSchedule: existsSync(GAME_DATA_PATH)
    ? (
        JSON.parse(readFileSync(GAME_DATA_PATH, `utf8`)) as GameData
      ).answers.map(({ ott }) => ott)
    : [],
})
mkdirSync(dirname(GAME_DATA_PATH), { recursive: true })
writeFileSync(GAME_DATA_PATH, `${JSON.stringify(data)}\n`)
console.log(
  `Saved ${data.tree.otts.filter(Boolean).length} clades in a tree of ${data.tree.parents.length} nodes, with ${data.answers.length} answers`,
)
