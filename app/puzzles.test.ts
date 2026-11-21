import { expect, test } from 'vitest'
import {
  formatPuzzleDate,
  localPuzzleNumber,
  newestPuzzleNumber,
  puzzleNumberForDate,
  puzzleNumberInTimeZone,
} from './puzzles.ts'

test.each([
  { date: { year: 2026, month: 11, day: 18 }, number: 1 },
  { date: { year: 2026, month: 11, day: 19 }, number: 2 },
  { date: { year: 2027, month: 1, day: 1 }, number: 45 },
])(`the Puzzle for $date is number $number`, ({ date, number }) => {
  expect(puzzleNumberForDate(date)).toBe(number)
})

test(`the newest Puzzle is the next day's once it's that day 14 hours ahead`, () => {
  const beforeKiribatiMidnight = new Date(`2026-11-18T09:59:00Z`)
  const afterKiribatiMidnight = new Date(`2026-11-18T10:01:00Z`)

  expect(newestPuzzleNumber(beforeKiribatiMidnight)).toBe(1)
  expect(newestPuzzleNumber(afterKiribatiMidnight)).toBe(2)
})

test(`a player whose date is before Puzzle 1's plays Puzzle 1`, () => {
  expect(localPuzzleNumber(new Date(2026, 10, 17, 20))).toBe(1)
})

test.each([
  { puzzle: 1, date: `Wednesday, Nov 18` },
  { puzzle: 45, date: `Friday, Jan 1` },
])(`Puzzle $puzzle's date is $date`, ({ puzzle, date }) => {
  expect(formatPuzzleDate(puzzle)).toBe(date)
})

test.each([
  { timeZone: `Pacific/Kiritimati`, puzzle: 2 },
  { timeZone: `America/Los_Angeles`, puzzle: 1 },
])(
  `at one instant, today's Puzzle in $timeZone is $puzzle`,
  ({ timeZone, puzzle }) => {
    const now = new Date(`2026-11-18T12:00:00Z`)

    expect(puzzleNumberInTimeZone(now, timeZone)).toBe(puzzle)
  },
)

test(`an unknown time zone has no today`, () => {
  expect(puzzleNumberInTimeZone(new Date(), `Mars/Olympus_Mons`)).toBeNull()
})
