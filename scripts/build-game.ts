// Builds data/game/game.json, which the app serves, from the accepted
// Verdicts in data/verdicts.json
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { Candidate } from './candidates.ts'
import { parseDatedTree } from './dated-tree.ts'
import { buildGameData } from './game-data.ts'
import {
  CANDIDATES_PATH,
  DATED_TREE_PATH,
  GAME_DATA_PATH,
  VERDICTS_PATH,
} from './paths.ts'
import type { Verdict } from './verdicts.ts'

const data = buildGameData({
  tree: parseDatedTree(readFileSync(DATED_TREE_PATH, `utf8`)),
  candidates: JSON.parse(readFileSync(CANDIDATES_PATH, `utf8`)) as Candidate[],
  verdicts: JSON.parse(readFileSync(VERDICTS_PATH, `utf8`)) as Verdict[],
})
mkdirSync(dirname(GAME_DATA_PATH), { recursive: true })
writeFileSync(GAME_DATA_PATH, `${JSON.stringify(data)}\n`)
console.log(
  `Saved ${data.tree.otts.filter(Boolean).length} clades in a tree of ${data.tree.parents.length} nodes, with ${data.answers.length} answers`,
)
