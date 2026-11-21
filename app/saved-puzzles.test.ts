import { expect, test } from 'vitest'
import { computeStats } from './saved-puzzles.ts'
import type { SavedPuzzle, SavedPuzzles } from './saved-puzzles.ts'

const solved = (
  guessCount: number,
  status: SavedPuzzle[`status`] = `solved`,
): SavedPuzzle => ({
  guesses: Array.from({ length: guessCount }, (_, index) => index),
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

  expect(computeStats(puzzles, 4)).toStrictEqual({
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

  expect(computeStats(puzzles, 3)).toStrictEqual({
    solved: 2,
    currentStreak: 1,
    longestStreak: 1,
    averageGuesses: 3,
  })
})

test(`a player who hasn't solved any puzzle has no average`, () => {
  expect(computeStats({}, 4).averageGuesses).toBeNull()
})
