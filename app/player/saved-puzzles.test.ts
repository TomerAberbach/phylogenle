import { expect, test, vi } from 'vitest'
import { computeStats, loadSavedPuzzles } from './saved-puzzles.ts'
import type { SavedPuzzle, SavedPuzzles } from './saved-puzzles.ts'

const solved = (
  guessCount: number,
  status: SavedPuzzle[`status`] = `solved`,
): SavedPuzzle => ({
  guesses: [
    ...Array.from({ length: guessCount - 1 }, (_, index) => index),
    guessCount - 1,
  ],
  status,
  mode: `default`,
})
const playing: SavedPuzzle = {
  guesses: [1],
  status: `playing`,
  mode: `default`,
}

test(`the current streak counts back from today's solved puzzle`, () => {
  const puzzles: SavedPuzzles = {
    1: solved(3),
    2: playing,
    3: solved(5),
    4: solved(4),
  }

  expect(computeStats(puzzles, 4)).toMatchObject({
    solved: 3,
    currentStreak: 2,
    longestStreak: 2,
    averageGuesses: 4,
  })
})

test(`the current streak holds through today until today is played`, () => {
  const puzzles: SavedPuzzles = { 2: solved(3), 3: solved(3) }

  expect(computeStats(puzzles, 4).currentStreak).toBe(2)
})

test(`a missed day ends the current streak`, () => {
  const puzzles: SavedPuzzles = { 1: solved(3), 2: solved(3) }

  expect(computeStats(puzzles, 4).currentStreak).toBe(0)
  expect(computeStats(puzzles, 4).longestStreak).toBe(2)
})

test(`a puzzle solved later from the archive doesn't count`, () => {
  const puzzles: SavedPuzzles = {
    1: solved(3),
    2: solved(9, `solved-late`),
    3: solved(3),
  }

  expect(computeStats(puzzles, 3)).toMatchObject({
    solved: 2,
    currentStreak: 1,
    longestStreak: 1,
    averageGuesses: 3,
  })
})

test(`a player who hasn't solved any puzzle has no average`, () => {
  expect(computeStats({}, 4).averageGuesses).toBeNull()
})

test(`solves are counted by ranges of guess counts`, () => {
  const puzzles: SavedPuzzles = {
    1: solved(5),
    2: solved(6),
    3: solved(10),
    4: solved(40),
  }

  expect(computeStats(puzzles, 4).guessCountRanges).toStrictEqual([
    { label: `1–5`, count: 1 },
    { label: `6–10`, count: 2 },
    { label: `11–15`, count: 0 },
    { label: `16–20`, count: 0 },
    { label: `21+`, count: 1 },
  ])
})

test(`a puzzle saved before modes existed loads in hard mode`, () => {
  vi.stubGlobal(`localStorage`, {
    getItem: () =>
      JSON.stringify({ 3: { guesses: [1, 2], status: `playing` } }),
  })

  expect(loadSavedPuzzles()).toStrictEqual({
    3: { guesses: [1, 2], status: `playing`, mode: `hard` },
  })

  vi.unstubAllGlobals()
})

test(`a puzzle opened without a guess loads without a mode`, () => {
  vi.stubGlobal(`localStorage`, {
    getItem: () =>
      JSON.stringify({ 3: { guesses: [], status: `playing`, mode: `hard` } }),
  })

  expect(loadSavedPuzzles()).toStrictEqual({
    3: { guesses: [], status: `playing` },
  })

  vi.unstubAllGlobals()
})

test(`a puzzle solved without a guess is dropped`, () => {
  vi.stubGlobal(`localStorage`, {
    getItem: () =>
      JSON.stringify({ 3: { guesses: [], status: `solved`, mode: `hard` } }),
  })

  expect(loadSavedPuzzles()).toStrictEqual({})

  vi.unstubAllGlobals()
})
