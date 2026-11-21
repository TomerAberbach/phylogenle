import { toPuzzleNumber } from '../puzzle/puzzles.ts'
import type { PuzzleNumber } from '../puzzle/puzzles.ts'
import { isTimeScale } from '../puzzle/time-scale.ts'
import type { TimeScale } from '../puzzle/time-scale.ts'
import { parseSavedPuzzle } from './saved-puzzles.ts'
import type { SavedPuzzle } from './saved-puzzles.ts'

/** Changes the browser's cookie, keeping the fields left out */
export const updatePuzzleCookie = (changes: Partial<PuzzleCookie>): void => {
  const current = parsePuzzleCookie(document.cookie)
  const next = readPuzzleCookie({ ...current, ...changes })
  if (!next) {
    return
  }

  document.cookie = `${NAME}=${encodeURIComponent(JSON.stringify(next))}; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax${location.protocol === `https:` ? `; Secure` : ``}`
}

/** Reads the cookie from a `Cookie` header, or null when it's missing or bad */
export const parsePuzzleCookie = (
  header: string | null,
): PuzzleCookie | null => {
  const raw = findCookieValue(header)
  if (raw === undefined) {
    return null
  }
  let value: unknown
  try {
    value = JSON.parse(decodeURIComponent(raw))
  } catch {
    return null
  }
  return readPuzzleCookie(value)
}

/** The raw value of the `phylogenle` cookie in a `Cookie` header */
const findCookieValue = (header: string | null): string | undefined =>
  header
    ?.split(`;`)
    .map(pair => pair.trim())
    .find(pair => pair.startsWith(`${NAME}=`))
    ?.slice(NAME.length + 1)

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

const NAME = `phylogenle`
/** A year, renewed whenever the player opens a Puzzle */
const MAX_AGE = 365 * 24 * 60 * 60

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
