import { isMode } from '../puzzle/mode.ts'
import type { Mode } from '../puzzle/mode.ts'
import { parsePuzzleNumber } from '../puzzle/puzzles.ts'
import { readStoredJson, storeJson } from './storage.ts'

/**
 * Reads the browser's saved puzzles, dropping any entry it can't read. A
 * browser that blocks storage starts with none
 */
export const loadSavedPuzzles = (): SavedPuzzles => {
  const stored = readStoredJson(STORAGE_KEY)
  if (typeof stored !== `object` || stored === null) {
    return {}
  }
  const puzzles: SavedPuzzles = {}
  for (const [key, value] of Object.entries(stored)) {
    const puzzle = parsePuzzleNumber(key)
    const saved = parseSavedPuzzle(value)
    if (puzzle !== null && saved !== null) {
      puzzles[puzzle] = saved
    }
  }
  return puzzles
}

export const storeSavedPuzzles = (puzzles: SavedPuzzles): void => {
  storeJson(STORAGE_KEY, puzzles)
}

/** Each Puzzle's progress, as the Past page shows it, by Puzzle */
export const summarizeProgress = (
  puzzles: SavedPuzzles,
): Map<number, Progress> =>
  new Map(
    Object.entries(puzzles).map(([puzzle, saved]) => [
      Number(puzzle),
      {
        isSolved: saved.status !== `playing`,
        guessCount: countCountedGuesses(saved),
      },
    ]),
  )

/** Whether a Puzzle is solved, and how many Guesses it took or has so far */
export type Progress = { isSolved: boolean; guessCount: number }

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
  const guessCounts = [...solved].map(puzzle =>
    countCountedGuesses(puzzles[puzzle]!),
  )
  return {
    solved: solved.size,
    currentStreak: countCurrentStreak(solved, today),
    longestStreak: countLongestStreak(solved, today),
    averageGuesses:
      guessCounts.length === 0
        ? null
        : guessCounts.reduce((total, count) => total + count, 0) /
          guessCounts.length,
    guessCountRanges: countGuessCountRanges(guessCounts),
  }
}

/**
 * A Saved puzzle from stored JSON, or null when it isn't one. The mode of one
 * with no Guesses is dropped, since the player's setting sets it until the
 * first Guess
 */
export const parseSavedPuzzle = (value: unknown): SavedPuzzle | null => {
  if (
    typeof value !== `object` ||
    value === null ||
    !(`guesses` in value) ||
    !Array.isArray(value.guesses) ||
    !value.guesses.every(ott => Number.isSafeInteger(ott)) ||
    !(`status` in value) ||
    !isStatus(value.status)
  ) {
    return null
  }
  const guesses = value.guesses as number[]
  const { status } = value
  if (!hasGuesses(guesses)) {
    return status === `playing` ? { guesses: [], status } : null
  }
  if (
    !(`mode` in value) ||
    !isMode(value.mode) ||
    !(`uncountedCount` in value) ||
    !Number.isSafeInteger(value.uncountedCount)
  ) {
    return null
  }
  const uncountedCount = value.uncountedCount as number
  return uncountedCount >= 0 && uncountedCount < guesses.length
    ? { guesses, status, mode: value.mode, uncountedCount }
    : null
}

/** How many of a Saved puzzle's Guesses count */
const countCountedGuesses = (saved: SavedPuzzle): number =>
  saved.guesses.length - (`uncountedCount` in saved ? saved.uncountedCount : 0)

/** Whether there's at least one Guess */
export const hasGuesses = (
  guesses: number[],
): guesses is [...number[], number] => guesses.length > 0

const isStatus = (value: unknown): value is Status =>
  value === `playing` || value === `solved` || value === `solved-late`

/** The current Streak's length, ending at today's Puzzle or yesterday's */
const countCurrentStreak = (solved: Set<number>, today: number): number => {
  let currentStreak = 0
  for (
    let puzzle = solved.has(today) ? today : today - 1;
    solved.has(puzzle);
    puzzle--
  ) {
    currentStreak++
  }
  return currentStreak
}

/** The longest Streak's length through today's Puzzle */
const countLongestStreak = (solved: Set<number>, today: number): number => {
  let longestStreak = 0
  let streak = 0
  for (let puzzle = 1; puzzle <= today; puzzle++) {
    streak = solved.has(puzzle) ? streak + 1 : 0
    longestStreak = Math.max(longestStreak, streak)
  }
  return longestStreak
}

/** How many of the guess counts fall in each range */
const countGuessCountRanges = (
  guessCounts: number[],
): Stats[`guessCountRanges`] =>
  GUESS_COUNT_RANGE_STARTS.map((start, index) => {
    const next = GUESS_COUNT_RANGE_STARTS[index + 1]
    return {
      label: next === undefined ? `${start}+` : `${start}–${next - 1}`,
      count: guessCounts.filter(
        count => count >= start && (next === undefined || count < next),
      ).length,
    }
  })

const STORAGE_KEY = `phylogenle:puzzles`

/** The lowest guess count of each range, the last open-ended */
const GUESS_COUNT_RANGE_STARTS = [1, 6, 11, 16, 21]

/**
 * The mode a Saved puzzle's first Guess locked it in, or null before its first
 * Guess, when the player's setting still applies
 */
export const lockedModeOf = (saved: SavedPuzzle | undefined): Mode | null =>
  saved !== undefined && `mode` in saved ? saved.mode : null

export type SavedPuzzles = Record<number, SavedPuzzle>

export type Stats = {
  solved: number
  currentStreak: number
  longestStreak: number
  averageGuesses: number | null
  /** How many Puzzles were solved in each range of guess counts */
  guessCountRanges: { label: string; count: number }[]
}

type Status = Extract<SavedPuzzle, { mode: Mode }>[`status`]

/**
 * A player's Guesses on one Puzzle, which the browser keeps. A Puzzle solved
 * on its own day counts toward stats. One solved later, from the Archive,
 * doesn't
 */
export type SavedPuzzle =
  | {
      /** Opened with no Guess placed, so the player's setting sets its mode */
      guesses: []
      status: `playing`
    }
  | {
      /** By OTT, in the order made, ending with the Answer once solved */
      guesses: [...number[], number]
      status: `playing` | `solved` | `solved-late`
      /** The player's setting at the Puzzle's first Guess */
      mode: Mode
      /** How many of the Guesses are Uncounted guesses */
      uncountedCount: number
    }
