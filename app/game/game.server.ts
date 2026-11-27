import type { Mode } from '../puzzle/mode.ts'
import { newestPuzzleNumber } from '../puzzle/puzzles.ts'
import type { PuzzleNumber } from '../puzzle/puzzles.ts'
import { readGameData } from './game-data-file.server.ts'
import { createGame } from './game.ts'
import type { Game, PuzzleView } from './game.ts'
import { serializeJson } from './serialized-json.server.ts'
import type { SerializedJson } from './serialized-json.server.ts'

/** Every name players can type, serialized once */
export const loadGuessNamesJson = (): SerializedJson => {
  guessNamesJson ??= serializeJson(loadGame().guessNames)
  return guessNamesJson
}

/** Every Clade's short text, serialized once */
export const loadShortTextsJson = (): SerializedJson => {
  shortTextsJson ??= serializeJson(loadGame().shortTexts)
  return shortTextsJson
}

/**
 * Places the Guesses on the Puzzle, or null for a Puzzle later than anyone's
 * today, which isn't served, so its Answer stays hidden
 */
export const viewServedPuzzle = (
  puzzle: PuzzleNumber,
  guessOtts: number[],
  mode: Mode,
): PuzzleView | null =>
  puzzle > newestPuzzleNumber(new Date())
    ? null
    : loadGame().viewPuzzle(puzzle, guessOtts, mode)

/** Reads the game's data once, on first use */
export const loadGame = (): Game => {
  game ??= createGame(readGameData(GAME_DATA_PATH))
  return game
}

/**
 * Built by `pnpm data:game`, relative to where the server runs, and decrypted
 * with GAME_DATA_KEY. The GAME_DATA_PATH environment variable overrides it
 */
const GAME_DATA_PATH = process.env.GAME_DATA_PATH ?? `data/game/game.json.enc`

let game: Game | undefined
let guessNamesJson: SerializedJson | undefined
let shortTextsJson: SerializedJson | undefined
