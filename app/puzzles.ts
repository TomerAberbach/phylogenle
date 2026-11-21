/** Puzzle 1 is this date's. Each later day has the next number */
const FIRST_PUZZLE_DATE = Date.UTC(2026, 10, 18)
const DAY = 24 * 60 * 60 * 1000

export const puzzleNumberForDate = ({
  year,
  month,
  day,
}: {
  year: number
  /** 1 to 12 */
  month: number
  day: number
}): number =>
  Math.floor((Date.UTC(year, month - 1, day) - FIRST_PUZZLE_DATE) / DAY) + 1

/** A Puzzle's date, at midnight UTC */
export const puzzleDate = (puzzle: number): Date =>
  new Date(FIRST_PUZZLE_DATE + (puzzle - 1) * DAY)

/** A Puzzle's date, such as "Friday, Nov 20" */
export const formatPuzzleDate = (puzzle: number): string =>
  puzzleDate(puzzle).toLocaleDateString(`en-US`, {
    weekday: `long`,
    month: `short`,
    day: `numeric`,
    timeZone: `UTC`,
  })

/**
 * The player's today, which is Puzzle 1 in time zones still on the day before
 * it
 */
export const localPuzzleNumber = (now: Date): number =>
  Math.max(
    1,
    puzzleNumberForDate({
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
    }),
  )

/**
 * The newest Puzzle anyone can play at this instant: the one for the date in
 * the time zone furthest ahead of UTC, 14 hours. A later Puzzle stays hidden
 */
export const newestPuzzleNumber = (now: Date): number => {
  const furthestAhead = new Date(now.getTime() + 14 * 60 * 60 * 1000)
  return puzzleNumberForDate({
    year: furthestAhead.getUTCFullYear(),
    month: furthestAhead.getUTCMonth() + 1,
    day: furthestAhead.getUTCDate(),
  })
}

/** A Puzzle number from a URL or a form, or null when it isn't one */
export const parsePuzzleNumber = (raw: unknown): number | null => {
  if (typeof raw !== `string` || raw === ``) {
    return null
  }
  const puzzle = Number(raw)
  return Number.isSafeInteger(puzzle) && puzzle >= 1 ? puzzle : null
}
