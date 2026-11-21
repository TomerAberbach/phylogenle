import { createCookie } from 'react-router'
import { toPuzzleNumber } from '../puzzle/puzzles.ts'
import type { PuzzleNumber } from '../puzzle/puzzles.ts'
import { isTimeScale } from '../puzzle/time-scale.ts'
import type { TimeScale } from '../puzzle/time-scale.ts'
import { parseSavedPuzzle } from './saved-puzzles.ts'
import type { Progress, SavedPuzzle } from './saved-puzzles.ts'

/**
 * Changes the browser's cookie, keeping the fields left out. An opened Puzzle
 * replaces the last one opened, and the newest Puzzle opened stays beside it
 */
export const updatePuzzleCookie = async ({
  opened,
  ...changes
}: Partial<Pick<PuzzleCookie, `timeZone` | `timeScale` | `progress`>> & {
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
  document.cookie = await serializePuzzleCookie(next, {
    secure: location.protocol === `https:`,
  })
}

/**
 * The cookie's `Set-Cookie` value, without the oldest Puzzles' progress that
 * would take it past `MAX_COOKIE_LENGTH`
 */
export const serializePuzzleCookie = async (
  cookie: PuzzleCookie,
  options: { secure: boolean },
): Promise<string> => {
  let { progress } = cookie
  for (;;) {
    const serialized = await puzzleCookie.serialize(
      { ...cookie, progress },
      options,
    )
    if (!progress || serialized.split(`;`, 1)[0]!.length <= MAX_COOKIE_LENGTH) {
      return serialized
    }
    progress = dropOldestProgress(progress)
  }
}

/**
 * The most characters of the cookie's name and value. Browsers ignore a cookie
 * past 4,096, and `createCookie` base64-encodes the JSON, a third longer
 */
const MAX_COOKIE_LENGTH = 4000

/** Drops the oldest quarter of the Puzzles that `encodeProgress` wrote */
const dropOldestProgress = (encoded: string): string => {
  const [first, tokens] = encoded.split(`:`) as [string, string]
  const list = tokens.split(`.`)
  const dropped = Math.ceil(list.length / 4)
  const rest = list.slice(dropped)
  return rest.length > 0 ? `${Number(first) + dropped}:${rest.join(`.`)}` : ``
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
  if (!puzzles.every(puzzle => puzzle !== null)) {
    return null
  }
  const progress =
    `progress` in value &&
    typeof value.progress === `string` &&
    PROGRESS_PATTERN.test(value.progress)
      ? value.progress
      : undefined
  return {
    timeZone: value.timeZone,
    timeScale: value.timeScale,
    puzzles,
    ...(progress !== undefined && { progress }),
  }
}

/**
 * Writes each Puzzle's progress compactly, such as `3:s5..p2` for Puzzle 3
 * solved in 5 Guesses, Puzzle 4 not played, and Puzzle 5 in progress with 2
 */
export const encodeProgress = (
  progress: ReadonlyMap<number, Progress>,
): string => {
  const last = Math.max(0, ...progress.keys())
  if (last === 0) {
    return ``
  }
  const first = Math.min(...progress.keys())
  const tokens = Array.from({ length: last - first + 1 }, (_, index) => {
    const puzzleProgress = progress.get(first + index)
    return puzzleProgress
      ? `${puzzleProgress.isSolved ? `s` : `p`}${puzzleProgress.guessCount}`
      : ``
  })
  return `${first}:${tokens.join(`.`)}`
}

/** Reads the progress `encodeProgress` wrote, by Puzzle */
export const decodeProgress = (
  encoded: string | undefined,
): Map<number, Progress> => {
  const progress = new Map<number, Progress>()
  if (!encoded) {
    return progress
  }
  const [first, tokens] = encoded.split(`:`) as [string, string]
  for (const [index, token] of tokens.split(`.`).entries()) {
    if (token) {
      progress.set(Number(first) + index, {
        isSolved: token.startsWith(`s`),
        guessCount: Number(token.slice(1)),
      })
    }
  }
  return progress
}

const PROGRESS_PATTERN = /^(?:\d+:(?:[ps]\d+)?(?:\.(?:[ps]\d+)?)*)?$/u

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
  /** Every Puzzle's progress, from `encodeProgress`, for the Past page */
  progress?: string
}

/** A Puzzle the player opened, with their Guesses */
type CookiePuzzle = { puzzle: PuzzleNumber; saved: SavedPuzzle }
