/** Puzzle 1 is this date's. Each later day has the next number */
const FIRST_PUZZLE_DATE = Date.UTC(2026, 10, 18)
const DAY = 24 * 60 * 60 * 1000

declare const puzzleNumberBrand: unique symbol

/** A Puzzle's number: a safe integer from 1, checked by `toPuzzleNumber` */
export type PuzzleNumber = number & { readonly [puzzleNumberBrand]: true }

/** The number as a Puzzle number, or null when it isn't one */
export const toPuzzleNumber = (value: unknown): PuzzleNumber | null =>
  Number.isSafeInteger(value) && (value as number) >= 1
    ? (value as PuzzleNumber)
    : null

/** The day's Puzzle, or Puzzle 1 on a day before it */
const clampToFirstPuzzle = (puzzle: number): PuzzleNumber =>
  toPuzzleNumber(puzzle) ?? (1 as PuzzleNumber)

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
const puzzleDate = (puzzle: number): Date =>
  new Date(FIRST_PUZZLE_DATE + (puzzle - 1) * DAY)

/** The default date format, the weekday with the month and day */
const WEEKDAY_AND_DAY: Intl.DateTimeFormatOptions = {
  weekday: `long`,
  month: `short`,
  day: `numeric`,
}

/** Date formatters in UTC, by their options as JSON */
const dateFormats = new Map<string, Intl.DateTimeFormat>()

/** A Puzzle's date, by default such as "Friday, Nov 20" */
export const formatPuzzleDate = (
  puzzle: number,
  options = WEEKDAY_AND_DAY,
): string => {
  const key = JSON.stringify(options)
  let format = dateFormats.get(key)
  if (!format) {
    format = new Intl.DateTimeFormat(`en-US`, { ...options, timeZone: `UTC` })
    dateFormats.set(key, format)
  }
  return format.format(puzzleDate(puzzle))
}

/**
 * The player's today, which is Puzzle 1 in time zones still on the day before
 * it
 */
export const localPuzzleNumber = (now: Date): PuzzleNumber =>
  clampToFirstPuzzle(
    puzzleNumberForDate({
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
    }),
  )

/** Numeric date formatters, by canonical time zone name */
const zoneDateFormats = new Map<string, Intl.DateTimeFormat>()

/**
 * Today's Puzzle in a time zone, such as `Europe/Paris`, like
 * `localPuzzleNumber`, or null for a time zone the runtime doesn't know
 */
export const puzzleNumberInTimeZone = (
  now: Date,
  timeZone: string,
): PuzzleNumber | null => {
  const format = zoneDateFormat(timeZone)
  if (!format) {
    return null
  }
  const parts = format.formatToParts(now)
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find(candidate => candidate.type === type)!.value)
  return clampToFirstPuzzle(
    puzzleNumberForDate({
      year: part(`year`),
      month: part(`month`),
      day: part(`day`),
    }),
  )
}

/**
 * A numeric date formatter for the time zone, cached when the name is
 * canonical, or null for a time zone the runtime doesn't know
 */
const zoneDateFormat = (timeZone: string): Intl.DateTimeFormat | null => {
  let format = zoneDateFormats.get(timeZone)
  if (!format) {
    try {
      format = new Intl.DateTimeFormat(`en-US`, {
        timeZone,
        year: `numeric`,
        month: `numeric`,
        day: `numeric`,
      })
    } catch {
      return null
    }
    // Only canonical names, so the cookie's spellings can't grow the cache
    if (format.resolvedOptions().timeZone === timeZone) {
      zoneDateFormats.set(timeZone, format)
    }
  }
  return format
}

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
export const parsePuzzleNumber = (raw: unknown): PuzzleNumber | null =>
  typeof raw === `string` && raw !== `` ? toPuzzleNumber(Number(raw)) : null
