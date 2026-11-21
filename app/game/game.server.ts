import { gzipSync } from 'node:zlib'
import { readGameData } from './game-data-file.server.ts'
import { createGame } from './game.ts'
import type { Game } from './game.ts'

/**
 * Every name players can type, serialized and compressed once since it's the
 * same for every request
 */
export const loadGuessNamesJson = (): {
  plain: string
  gzipped: Uint8Array<ArrayBuffer>
} => {
  if (!guessNamesJson) {
    const plain = JSON.stringify(loadGame().guessNames)
    guessNamesJson = { plain, gzipped: new Uint8Array(gzipSync(plain)) }
  }
  return guessNamesJson
}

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
let guessNamesJson:
  { plain: string; gzipped: Uint8Array<ArrayBuffer> } | undefined
