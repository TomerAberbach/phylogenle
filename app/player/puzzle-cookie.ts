import { createCookie } from 'react-router'
import { toPuzzleNumber } from '../puzzle/puzzles.ts'
import type { PuzzleNumber } from '../puzzle/puzzles.ts'
import { isTimeScale } from '../puzzle/time-scale.ts'
import type { TimeScale } from '../puzzle/time-scale.ts'
import { parseSavedPuzzle } from './saved-puzzles.ts'
import type { SavedPuzzle } from './saved-puzzles.ts'

/** Changes the browser's cookie, keeping the fields left out */
export const updatePuzzleCookie = async (
  changes: Partial<PuzzleCookie>,
): Promise<void> => {
  const current = await parsePuzzleCookie(document.cookie)
  const next = readPuzzleCookie({ ...current, ...changes })
  if (!next) {
    return
  }
  document.cookie = await puzzleCookie.serialize(next, {
    secure: location.protocol === `https:`,
  })
}

/** Reads the cookie from a `Cookie` header, or null when it's missing or bad */
export const parsePuzzleCookie = async (
  header: string | null,
): Promise<PuzzleCookie | null> =>
  readPuzzleCookie(await puzzleCookie.parse(header))

/** The cookie's fields from its JSON, or null when one is missing or bad */
const readPuzzleCookie = (value: unknown): PuzzleCookie | null => {
  if (
    typeof value !== `object` ||
    value === null ||
    !(`timeZone` in value) ||
    typeof value.timeZone !== `string` ||
    !(`timeScale` in value) ||
    !isTimeScale(value.timeScale) ||
    !(`puzzle` in value) ||
    !(`saved` in value)
  ) {
    return null
  }
  const puzzle = toPuzzleNumber(value.puzzle)
  const saved = parseSavedPuzzle(value.saved)
  return puzzle === null || saved === null
    ? null
    : { timeZone: value.timeZone, timeScale: value.timeScale, puzzle, saved }
}

/** A year, renewed whenever the player opens a Puzzle */
const MAX_AGE = 365 * 24 * 60 * 60

/** The `phylogenle` cookie, which holds its value as encoded JSON */
const puzzleCookie = createCookie(`phylogenle`, {
  path: `/`,
  sameSite: `lax`,
  maxAge: MAX_AGE,
})

/**
 * What the server needs to render the Puzzle the player last opened, which
 * the browser copies into a cookie from its storage
 */
export type PuzzleCookie = {
  /** An IANA time zone, such as `Europe/Paris`, which sets the player's today */
  timeZone: string
  timeScale: TimeScale
  puzzle: PuzzleNumber
  saved: SavedPuzzle
}
