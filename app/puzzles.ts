// Puzzle 1 is this date's. Each later day has the next number
const FIRST_PUZZLE_DATE = Date.UTC(2026, 10, 18)
const DAY = 24 * 60 * 60 * 1000

// The Puzzle for a calendar date, such as the player's local date
export const puzzleNumberForDate = ({
  year,
  month,
  day,
}: {
  year: number
  // 1 to 12
  month: number
  day: number
}): number =>
  Math.floor((Date.UTC(year, month - 1, day) - FIRST_PUZZLE_DATE) / DAY) + 1

// The player's today, which is Puzzle 1 in time zones still on the day before
// it
export const localPuzzleNumber = (now: Date): number =>
  Math.max(
    1,
    puzzleNumberForDate({
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
    }),
  )

// The newest Puzzle anyone can play at this instant: the one for the date in
// the time zone furthest ahead of UTC, 14 hours. A later Puzzle stays hidden
export const newestPuzzleNumber = (now: Date): number => {
  const furthestAhead = new Date(now.getTime() + 14 * 60 * 60 * 1000)
  return puzzleNumberForDate({
    year: furthestAhead.getUTCFullYear(),
    month: furthestAhead.getUTCMonth() + 1,
    day: furthestAhead.getUTCDate(),
  })
}
