import { href } from 'react-router'
import type { PuzzleView } from '../game/game.ts'
import {
  choosePuzzle,
  localPuzzleNumber,
  toMinute,
  toPuzzleNumber,
} from '../puzzle/puzzles.ts'
import type { PuzzleNumber } from '../puzzle/puzzles.ts'
import type { TimeScale } from '../puzzle/time-scale.ts'
import { encodeProgress, updatePuzzleCookie } from './puzzle-cookie.ts'
import {
  hasGuesses,
  loadSavedPuzzles,
  storeSavedPuzzles,
  summarizeProgress,
} from './saved-puzzles.ts'
import type { SavedPuzzle, SavedPuzzles } from './saved-puzzles.ts'
import { loadSettings, modeOf } from './settings.ts'
import type { Settings } from './settings.ts'

/**
 * Saves a Guess in the browser, for the next `loadPuzzle` to place. The
 * Puzzle's first Guess sets its mode from the player's settings
 */
export const saveGuess = (guess: Guess): void => {
  latestGuess = guess
  const { puzzle, ott } = guess
  const savedPuzzles = loadSavedPuzzles()
  const saved = savedPuzzles[puzzle]
  const guesses: readonly number[] = saved?.guesses ?? []
  if (saved !== undefined && saved.status !== `playing`) {
    return
  }
  if (!guesses.includes(ott)) {
    savedPuzzles[puzzle] = {
      guesses: [...guesses, ott],
      status: `playing`,
      mode: modeOf(saved, loadSettings()),
      // The server's next placement says whether the new Guess counts
      uncountedCount:
        saved !== undefined && `uncountedCount` in saved
          ? saved.uncountedCount
          : 0,
    }
    storeSavedPuzzles(savedPuzzles)
  }
}

/**
 * Places the player's Guesses from the browser's storage on the requested
 * Puzzle, or else on today's, or on the Puzzle of the Guess just made. Keeps
 * the Saved puzzle as the server placed it, and copies it into the cookie for
 * the server's next render
 */
export const loadPuzzle = async (
  requested: PuzzleNumber | null,
): Promise<LoadedPuzzle> => {
  const guess = latestGuess
  latestGuess = undefined
  const savedPuzzles = loadSavedPuzzles()
  const settings = loadSettings()
  const { today, puzzle, view } = await fetchPuzzleView(
    guess?.puzzle ?? requested,
    savedPuzzles,
    settings,
  )
  const isToday = guess?.isToday ?? puzzle === today
  const saved = savedPuzzles[puzzle]
  const placed = placeSavedPuzzle(view, saved, settings, isToday)
  savedPuzzles[puzzle] = placed
  storeSavedPuzzles(savedPuzzles)
  const { timeScale } = settings
  const { timeZone } = new Intl.DateTimeFormat().resolvedOptions()
  await updatePuzzleCookie({
    timeZone,
    timeScale,
    opened: { puzzle, saved: placed },
    progress: encodeProgress(summarizeProgress(savedPuzzles)),
  })
  return {
    puzzle,
    isToday,
    view,
    saved: placed,
    timeScale,
    clock: { timeZone, renderedAt: toMinute(Date.now()) },
  }
}

/**
 * Places the saved Guesses on the requested Puzzle, or else on today's. A
 * device whose clock runs ahead of every time zone gets the day before, which
 * the server serves
 */
const fetchPuzzleView = async (
  requested: PuzzleNumber | null,
  savedPuzzles: SavedPuzzles,
  settings: Settings,
): Promise<{ today: PuzzleNumber; puzzle: PuzzleNumber; view: PuzzleView }> => {
  const localToday = localPuzzleNumber(new Date())
  const yesterday = toPuzzleNumber(localToday - 1)
  for (const today of yesterday === null
    ? [localToday]
    : [localToday, yesterday]) {
    const puzzle = choosePuzzle(requested, today)
    const response = await fetch(
      writePuzzleViewUrl(puzzle, savedPuzzles[puzzle], settings),
    )
    if (response.ok) {
      return { today, puzzle, view: (await response.json()) as PuzzleView }
    }
    if (response.status !== 404 || puzzle !== today) {
      throw new Response(null, { status: response.status })
    }
  }
  throw new Response(null, { status: 404 })
}

/** The API URL that places the saved Guesses on the Puzzle in its mode */
const writePuzzleViewUrl = (
  puzzle: number,
  saved: SavedPuzzle | undefined,
  settings: Settings,
): string => {
  const params = new URLSearchParams({
    guesses: (saved?.guesses ?? []).join(`,`),
    mode: modeOf(saved, settings),
  })
  return `${href(`/api/puzzles/:puzzle`, { puzzle: String(puzzle) })}?${params}`
}

/**
 * The Saved puzzle as the server placed it, with its Uncounted guesses and
 * without any Guess it skipped, such as one no longer in the Guess pool. A
 * Puzzle solved on its own day counts toward Stats, and one solved from the
 * Archive doesn't
 */
const placeSavedPuzzle = (
  view: PuzzleView,
  saved: SavedPuzzle | undefined,
  settings: Settings,
  isToday: boolean,
): SavedPuzzle => {
  const misses = view.misses.map(({ ott }) => ott)
  const uncountedCount = view.misses.filter(({ counts }) => !counts).length
  if (view.status !== `solved`) {
    return hasGuesses(misses)
      ? {
          guesses: misses,
          status: `playing`,
          mode: modeOf(saved, settings),
          uncountedCount,
        }
      : { guesses: [], status: `playing` }
  }
  const wasSolved = saved !== undefined && saved.status !== `playing`
  return {
    guesses: [...misses, view.answer.ott],
    status: wasSolved ? saved.status : isToday ? `solved` : `solved-late`,
    mode: view.mode,
    uncountedCount,
  }
}

/**
 * The Guess just made. The load after the Guess shows its Puzzle, and counts
 * it as the player's today if it was when they guessed, even after midnight
 * has passed since
 */
let latestGuess: Guess | undefined

/** A Puzzle with the player's Guesses placed, as the home page renders it */
export type LoadedPuzzle = {
  puzzle: PuzzleNumber
  /** Whether it's the player's today, so a Solve counts toward Stats */
  isToday: boolean
  view: PuzzleView
  saved: SavedPuzzle
  timeScale: TimeScale
  /**
   * The player's time zone and the minute the page was rendered at, so the
   * server and the browser count down to the next Puzzle alike
   */
  clock: Clock
}

export type Clock = { timeZone: string; renderedAt: number }

/** A Guess the player just made, by OTT */
type Guess = { puzzle: PuzzleNumber; isToday: boolean; ott: number }
