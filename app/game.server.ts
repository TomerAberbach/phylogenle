import { readFileSync } from 'node:fs'
import { createGame } from './game.ts'
import type { Game, GameData } from './game.ts'

// Built by `pnpm data:game`, relative to where the server runs. The
// GAME_DATA_PATH environment variable overrides it
const GAME_DATA_PATH = process.env.GAME_DATA_PATH ?? `data/game/game.json`

let game: Game | undefined
let guessNamesJson: string | undefined

// Reads the game's data once, on first use
export const loadGame = (): Game => {
  game ??= createGame(
    JSON.parse(readFileSync(GAME_DATA_PATH, `utf8`)) as GameData,
  )
  return game
}

// Every name players can type, serialized once since it's the same for every
// request
export const loadGuessNamesJson = (): string => {
  guessNamesJson ??= JSON.stringify(loadGame().guessNames)
  return guessNamesJson
}
