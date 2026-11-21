import { createCookie } from 'react-router'
import { toPuzzleNumber } from '../puzzle/puzzles.ts'
import type { PuzzleNumber } from '../puzzle/puzzles.ts'
import { isTimeScale } from '../puzzle/time-scale.ts'
import type { TimeScale } from '../puzzle/time-scale.ts'
import { parseSavedPuzzle } from './saved-puzzles.ts'
import type { SavedPuzzle } from './saved-puzzles.ts'

/**
 * Changes the browser's cookie, keeping the fields left out. An opened Puzzle
 * replaces the last one opened, and the newest Puzzle opened stays beside it
 */
export const updatePuzzleCookie = async ({
  opened,
  ...changes
}: Partial<Pick<PuzzleCookie, `timeZone` | `timeScale`>> & {
  opened?: CookiePuzzle
}): Promise<void> => {
  const current = await parsePuzzleCookie(document.cookie)
  const puzzles =
    opened === undefined
      ? current?.puzzles
      : rememberOpened(current?.puzzles ?? [], opened)
  const next = readPuzzleCookie({ ...current, ...changes, puzzles })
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

/**
 * The player's Saved puzzle for the requested Puzzle, from the cookie, or null
 * when only the browser's storage has it. A Puzzle newer than every one the
 * player opened has no Guesses, since opening it would have written the cookie
 */
export const findSavedPuzzle = (
  cookie: PuzzleCookie | null,
  requested: PuzzleNumber,
): SavedPuzzle | null => {
  const puzzles = cookie?.puzzles ?? []
  const opened = puzzles.find(({ puzzle }) => puzzle === requested)
  if (opened) {
    return opened.saved
  }
  return puzzles.every(({ puzzle }) => puzzle < requested)
    ? { guesses: [], status: `playing` }
    : null
}

/** The opened Puzzle, then the newest one opened when that's another */
const rememberOpened = (
  previous: readonly CookiePuzzle[],
  opened: CookiePuzzle,
): CookiePuzzle[] => {
  const newest = previous
    .filter(({ puzzle }) => puzzle > opened.puzzle)
    .toSorted((first, second) => second.puzzle - first.puzzle)
    .at(0)
  return newest ? [opened, newest] : [opened]
}

/** The cookie's fields from its JSON, or null when one is missing or bad */
const readPuzzleCookie = (value: unknown): PuzzleCookie | null => {
  if (
    typeof value !== `object` ||
    value === null ||
    !(`timeZone` in value) ||
    typeof value.timeZone !== `string` ||
    !(`timeScale` in value) ||
    !isTimeScale(value.timeScale) ||
    !(`puzzles` in value) ||
    !Array.isArray(value.puzzles) ||
    value.puzzles.length === 0 ||
    value.puzzles.length > 2
  ) {
    return null
  }
  const puzzles = (value.puzzles as unknown[]).map(readCookiePuzzle)
  return puzzles.every(puzzle => puzzle !== null)
    ? { timeZone: value.timeZone, timeScale: value.timeScale, puzzles }
    : null
}

const readCookiePuzzle = (value: unknown): CookiePuzzle | null => {
  if (
    typeof value !== `object` ||
    value === null ||
    !(`puzzle` in value) ||
    !(`saved` in value)
  ) {
    return null
  }
  const puzzle = toPuzzleNumber(value.puzzle)
  const saved = parseSavedPuzzle(value.saved)
  return puzzle === null || saved === null ? null : { puzzle, saved }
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
 * What the server needs to render the Puzzles the player opened, which the
 * browser copies into a cookie from its storage
 */
export type PuzzleCookie = {
  /** An IANA time zone, such as `Europe/Paris`, which sets the player's today */
  timeZone: string
  timeScale: TimeScale
  /** The Puzzle last opened, then the newest one opened when that's another */
  puzzles: CookiePuzzle[]
}

/** A Puzzle the player opened, with their Guesses */
type CookiePuzzle = { puzzle: PuzzleNumber; saved: SavedPuzzle }
