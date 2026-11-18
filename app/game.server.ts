import { readFileSync } from 'node:fs'
import { createGame } from './game.ts'
import type { Game, GameData } from './game.ts'

// Built by `pnpm data:game`, relative to where the server runs. Tests point
// GAME_DATA_PATH at a small game whose Answers they know
const GAME_DATA_PATH = process.env.GAME_DATA_PATH ?? `data/game/game.json`

let game: Game | undefined

// Reads the game's data once, on first use
export const loadGame = (): Game => {
  game ??= createGame(
    JSON.parse(readFileSync(GAME_DATA_PATH, `utf8`)) as GameData,
  )
  return game
}
