import type { Mode } from './game.ts'
import { parsePuzzleNumber } from './puzzles.ts'

/**
 * A player's Guesses on one Puzzle, which the browser keeps. A Puzzle solved
 * on its own day counts toward stats. One solved later, from the Archive,
 * doesn't. The mode is the player's setting at the Puzzle's first Guess
 */
export type SavedPuzzle = {
  guesses: number[]
  status: `playing` | `solved` | `solved-late`
  mode: Mode
}

export type SavedPuzzles = Record<number, SavedPuzzle>

const STORAGE_KEY = `phylogenle:puzzles`
const STATUSES = new Set([`playing`, `solved`, `solved-late`])
const MODES = new Set([`default`, `hard`])

/**
 * Reads the browser's saved puzzles, dropping any entry it can't read. A
 * browser that blocks storage starts with none
 */
export const loadSavedPuzzles = (): SavedPuzzles => {
  let stored: unknown
  try {
    stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? `{}`)
  } catch {
    return {}
  }
  if (typeof stored !== `object` || stored === null) {
    return {}
  }
  const puzzles: SavedPuzzles = {}
  for (const [key, value] of Object.entries(stored)) {
    const puzzle = parsePuzzleNumber(key)
    const saved = addMissingMode(value)
    if (puzzle !== null && isSavedPuzzle(saved)) {
      puzzles[puzzle] = saved
    }
  }
  return puzzles
}

/**
 * Gives a Saved puzzle stored before modes existed Hard mode, under which
 * every Guess counted as it did then
 */
const addMissingMode = (value: unknown): unknown =>
  typeof value === `object` && value !== null && !(`mode` in value)
    ? { ...value, mode: `hard` }
    : value

export const isSavedPuzzle = (value: unknown): value is SavedPuzzle =>
  typeof value === `object` &&
  value !== null &&
  `guesses` in value &&
  Array.isArray(value.guesses) &&
  value.guesses.every(ott => Number.isSafeInteger(ott)) &&
  `status` in value &&
  STATUSES.has(value.status as string) &&
  `mode` in value &&
  MODES.has(value.mode as string)

export const storeSavedPuzzles = (puzzles: SavedPuzzles): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(puzzles))
  } catch {
    // The game still works without storage, and forgets on reload
  }
}

export type Stats = {
  solved: number
  currentStreak: number
  longestStreak: number
  averageGuesses: number | null
  /** How many Puzzles were solved in each range of guess counts */
  guessCountRanges: { label: string; count: number }[]
}

/** The lowest guess count of each range, the last open-ended */
const GUESS_COUNT_RANGE_STARTS = [1, 6, 11, 16, 21]

/**
 * Counts the daily Puzzles solved on their own day. A streak is a run of
 * consecutive such Puzzles, and the current one ends at today's Puzzle or,
 * when today's isn't solved yet, yesterday's
 */
export const computeStats = (puzzles: SavedPuzzles, today: number): Stats => {
  const solved = new Set(
    Object.entries(puzzles)
      .filter(([, saved]) => saved.status === `solved`)
      .map(([puzzle]) => Number(puzzle)),
  )
  let longestStreak = 0
  let streak = 0
  for (let puzzle = 1; puzzle <= today; puzzle++) {
    streak = solved.has(puzzle) ? streak + 1 : 0
    longestStreak = Math.max(longestStreak, streak)
  }
  let currentStreak = 0
  for (
    let puzzle = solved.has(today) ? today : today - 1;
    solved.has(puzzle);
    puzzle--
  ) {
    currentStreak++
  }
  const guessCounts = [...solved].map(puzzle => puzzles[puzzle]!.guesses.length)
  const guessCountRanges = GUESS_COUNT_RANGE_STARTS.map((start, index) => {
    const next = GUESS_COUNT_RANGE_STARTS[index + 1]
    return {
      label: next === undefined ? `${start}+` : `${start}–${next - 1}`,
      count: guessCounts.filter(
        count => count >= start && (next === undefined || count < next),
      ).length,
    }
  })
  return {
    solved: solved.size,
    currentStreak,
    longestStreak,
    averageGuesses:
      guessCounts.length === 0
        ? null
        : guessCounts.reduce((total, count) => total + count, 0) /
          guessCounts.length,
    guessCountRanges,
  }
}
