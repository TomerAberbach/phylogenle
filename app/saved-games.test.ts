import { expect, test } from 'vitest'
import { computeStats } from './saved-games.ts'
import type { SavedGames } from './saved-games.ts'

const solved = (guessCount: number) => ({
  guesses: Array.from({ length: guessCount }, (_, index) => index),
  isSolved: true,
})
const unsolved = { guesses: [1], isSolved: false }

test(`the current streak counts back from today's solved puzzle`, () => {
  const games: SavedGames = {
    1: solved(3),
    2: unsolved,
    3: solved(5),
    4: solved(4),
  }

  expect(computeStats(games, 4)).toStrictEqual({
    solved: 3,
    currentStreak: 2,
    longestStreak: 2,
    averageGuesses: 4,
  })
})

test(`the current streak holds through today until today is played`, () => {
  const games: SavedGames = { 2: solved(3), 3: solved(3) }

  expect(computeStats(games, 4).currentStreak).toBe(2)
})

test(`a missed day ends the current streak`, () => {
  const games: SavedGames = { 1: solved(3), 2: solved(3) }

  expect(computeStats(games, 4).currentStreak).toBe(0)
  expect(computeStats(games, 4).longestStreak).toBe(2)
})

test(`a player who hasn't solved any puzzle has no average`, () => {
  expect(computeStats({}, 4).averageGuesses).toBeNull()
})
