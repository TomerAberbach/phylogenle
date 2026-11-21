import { href } from 'react-router'
import type { PuzzleView } from '../game/game.ts'
import { localPuzzleNumber, toPuzzleNumber } from '../puzzle/puzzles.ts'
import type { PuzzleNumber } from '../puzzle/puzzles.ts'
import type { TimeScale } from '../puzzle/time-scale.ts'
import { updatePuzzleCookie } from './puzzle-cookie.ts'
import {
  hasGuesses,
  loadSavedPuzzles,
  storeSavedPuzzles,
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
  if (
    placed.guesses.join(`,`) !== saved?.guesses.join(`,`) ||
    placed.status !== saved.status
  ) {
    savedPuzzles[puzzle] = placed
    storeSavedPuzzles(savedPuzzles)
  }
  const { timeScale } = settings
  const placedGuesses: readonly number[] = placed.guesses
  updatePuzzleCookie({
    timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
    timeScale,
    puzzle,
    saved: placed,
  })
  return {
    puzzle,
    isToday,
    view,
    saved: placed,
    // The server places every Guess but a Refused guess
    refusedName:
      view.status === `playing` && guess && !placedGuesses.includes(guess.ott)
        ? guess.name
        : null,
    timeScale,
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
    const puzzle = requested !== null && requested <= today ? requested : today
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
 * The Saved puzzle as the server placed it, without any Guess it skipped,
 * such as a Refused guess or one no longer in the Guess pool. A Puzzle solved
 * on its own day counts toward Stats, and one solved from the Archive doesn't
 */
const placeSavedPuzzle = (
  view: PuzzleView,
  saved: SavedPuzzle | undefined,
  settings: Settings,
  isToday: boolean,
): SavedPuzzle => {
  const misses = view.misses.map(({ ott }) => ott)
  if (view.status !== `solved`) {
    return hasGuesses(misses)
      ? { guesses: misses, status: `playing`, mode: modeOf(saved, settings) }
      : { guesses: [], status: `playing` }
  }
  const wasSolved = saved !== undefined && saved.status !== `playing`
  return {
    guesses: [...misses, view.answer.ott],
    status: wasSolved ? saved.status : isToday ? `solved` : `solved-late`,
    mode: view.mode,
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
  /**
   * The name of the Guess just made, when it was a Refused guess on a Puzzle
   * with a Miss placed
   */
  refusedName: string | null
  timeScale: TimeScale
}

/** A Guess the player just made, by OTT and the name they picked */
type Guess = {
  puzzle: PuzzleNumber
  isToday: boolean
  ott: number
  name: string
}
