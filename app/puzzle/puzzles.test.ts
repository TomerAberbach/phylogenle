import { expect, test } from 'vitest'
import {
  choosePuzzle,
  formatPuzzleDate,
  localPuzzleNumber,
  minutesUntilNextPuzzle,
  newestPuzzleNumber,
  puzzleNumberForDate,
  puzzleNumberInTimeZone,
} from './puzzles.ts'
import type { PuzzleNumber } from './puzzles.ts'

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

test(`an unknown time zone's today is UTC's`, () => {
  const now = new Date(`2026-11-18T23:00:00Z`)

  const puzzle = puzzleNumberInTimeZone(now, `Mars/Olympus_Mons`)

  expect(puzzle).toBe(puzzleNumberInTimeZone(now, `UTC`))
})

test.each([
  { requested: 3, chosen: 3 },
  { requested: 5, chosen: 5 },
  { requested: 6, chosen: 5 },
  { requested: null, chosen: 5 },
])(
  `a request for Puzzle $requested on Puzzle 5's day picks Puzzle $chosen`,
  ({ requested, chosen }) => {
    expect(
      choosePuzzle(requested as PuzzleNumber | null, 5 as PuzzleNumber),
    ).toBe(chosen)
  },
)

test.each([
  {
    case: `a plain day`,
    now: `2026-11-21T12:00:00Z`,
    timeZone: `America/New_York`,
    minutes: 17 * 60,
  },
  {
    case: `a time zone off by half an hour`,
    now: `2026-11-21T12:00:00Z`,
    timeZone: `Asia/Kolkata`,
    minutes: 6 * 60 + 30,
  },
  {
    case: `a day an hour longer as clocks fall back`,
    now: `2026-11-01T04:30:00Z`,
    timeZone: `America/New_York`,
    minutes: 24 * 60 + 30,
  },
  {
    case: `a day an hour shorter as clocks spring forward`,
    now: `2026-03-29T00:30:00Z`,
    timeZone: `Europe/London`,
    minutes: 22 * 60 + 30,
  },
  {
    case: `an unknown time zone, as UTC`,
    now: `2026-11-21T22:00:00Z`,
    timeZone: `Not/AZone`,
    minutes: 2 * 60,
  },
])(
  `the next puzzle starts at midnight on $case`,
  ({ now, timeZone, minutes }) => {
    expect(minutesUntilNextPuzzle(new Date(now), timeZone)).toBe(minutes)
  },
)
