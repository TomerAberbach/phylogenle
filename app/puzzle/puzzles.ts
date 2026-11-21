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

/**
 * Today's Puzzle in a time zone, such as `Europe/Paris`, like
 * `localPuzzleNumber`, or null for a time zone the runtime doesn't know
 */
export const puzzleNumberInTimeZone = (
  now: Date,
  timeZone: string,
): PuzzleNumber | null => {
  let format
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
 * The minutes from `now` until the next midnight in the time zone, when the
 * next Puzzle starts there, rounded up. A time zone the runtime doesn't know
 * counts as UTC
 */
export const minutesUntilNextPuzzle = (now: Date, timeZone: string): number => {
  const minuteOfDay = (instant: Date): number => {
    const parts = clockFormat(timeZone).formatToParts(instant)
    const part = (type: Intl.DateTimeFormatPartTypes) =>
      Number(parts.find(candidate => candidate.type === type)!.value)
    return part(`hour`) * 60 + part(`minute`) + part(`second`) / 60
  }
  const minutes = DAY_MINUTES - minuteOfDay(now)
  // A day when the clocks change has 23 or 25 hours, so the guess lands an
  // hour off midnight, and the hour it lands at says which way
  const landing = minuteOfDay(new Date(now.getTime() + minutes * 60_000))
  const correction =
    landing > DAY_MINUTES / 2 ? DAY_MINUTES - landing : -landing
  return Math.ceil(minutes + correction)
}

/** The start of the instant's minute, in milliseconds since the epoch */
export const toMinute = (time: number): number =>
  Math.floor(time / 60_000) * 60_000

/** Formats the time of day in the time zone, or in UTC for an unknown one */
const clockFormat = (timeZone: string): Intl.DateTimeFormat => {
  let format = clockFormats.get(timeZone)
  if (!format) {
    const options: Intl.DateTimeFormatOptions = {
      hour: `numeric`,
      minute: `numeric`,
      second: `numeric`,
      hourCycle: `h23`,
    }
    try {
      format = new Intl.DateTimeFormat(`en-US`, { ...options, timeZone })
    } catch {
      format = new Intl.DateTimeFormat(`en-US`, { ...options, timeZone: `UTC` })
    }
    clockFormats.set(timeZone, format)
  }
  return format
}

const clockFormats = new Map<string, Intl.DateTimeFormat>()

const DAY_MINUTES = 24 * 60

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

/**
 * The requested Puzzle when it's no later than today, or else today's. The
 * server and the browser must pick the same Puzzle
 */
export const choosePuzzle = (
  requested: PuzzleNumber | null,
  today: PuzzleNumber,
): PuzzleNumber =>
  requested !== null && requested <= today ? requested : today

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

/** Puzzle 1 is this date's. Each later day has the next number */
const FIRST_PUZZLE_DATE = Date.UTC(2026, 10, 18)
const DAY = 24 * 60 * 60 * 1000

/** The number as a Puzzle number, or null when it isn't one */
export const toPuzzleNumber = (value: unknown): PuzzleNumber | null =>
  Number.isSafeInteger(value) && (value as number) >= 1
    ? (value as PuzzleNumber)
    : null

declare const puzzleNumberBrand: unique symbol

/** A Puzzle's number: a safe integer from 1, checked by `toPuzzleNumber` */
export type PuzzleNumber = number & { readonly [puzzleNumberBrand]: true }
