import { createCookie } from 'react-router'
import { expect, test } from 'vitest'
import { toPuzzleNumber } from '../puzzle/puzzles.ts'
import {
  decodeProgress,
  encodeProgress,
  findSavedPuzzle,
  parsePuzzleCookie,
  serializePuzzleCookie,
} from './puzzle-cookie.ts'
import type { PuzzleCookie } from './puzzle-cookie.ts'
import type { SavedPuzzle } from './saved-puzzles.ts'

const SAVED: SavedPuzzle = {
  guesses: [1, 2],
  status: `playing`,
  mode: `default`,
  uncountedCount: 0,
}

const COOKIE: PuzzleCookie = {
  timeZone: `Europe/Paris`,
  timeScale: `zoomed`,
  puzzles: [{ puzzle: toPuzzleNumber(3)!, saved: SAVED }],
}

/** A `Cookie` header with another site's cookie and one holding the value */
const header = async (value: unknown) =>
  `other=1; ${(await createCookie(`phylogenle`).serialize(value)).split(`;`)[0]}`

test(`the cookie is read from among the request's cookies`, async () => {
  await expect(parsePuzzleCookie(await header(COOKIE))).resolves.toStrictEqual(
    COOKIE,
  )
})

test.each([
  { case: `no cookie`, cookieHeader: null },
  { case: `another site's cookie`, cookieHeader: `other=1` },
  { case: `a cookie that isn't JSON`, cookieHeader: `phylogenle=%7B` },
  {
    case: `a cookie with bad guesses`,
    cookieHeader: await header({
      ...COOKIE,
      puzzles: [{ puzzle: 3, saved: { ...SAVED, guesses: [`x`] } }],
    }),
  },
  {
    case: `a cookie for a puzzle before the first`,
    cookieHeader: await header({
      ...COOKIE,
      puzzles: [{ puzzle: 0, saved: SAVED }],
    }),
  },
])(`a request with $case has no cookie`, async ({ cookieHeader }) => {
  await expect(parsePuzzleCookie(cookieHeader)).resolves.toBeNull()
})

const cookieWith = (...puzzles: number[]): PuzzleCookie => ({
  timeZone: `Europe/Paris`,
  timeScale: `zoomed`,
  puzzles: puzzles.map(puzzle => ({
    puzzle: toPuzzleNumber(puzzle)!,
    saved: SAVED,
  })),
})

test.each([
  {
    case: `the puzzle last opened`,
    cookie: cookieWith(3, 5),
    requested: 3,
    saved: SAVED,
  },
  {
    case: `the newest puzzle opened`,
    cookie: cookieWith(3, 5),
    requested: 5,
    saved: SAVED,
  },
  {
    case: `a puzzle newer than every one opened`,
    cookie: cookieWith(3, 5),
    requested: 6,
    saved: { guesses: [], status: `playing` },
  },
  {
    case: `a puzzle and no cookie`,
    cookie: null,
    requested: 6,
    saved: { guesses: [], status: `playing` },
  },
  {
    case: `an older puzzle the cookie lacks`,
    cookie: cookieWith(3, 5),
    requested: 4,
    saved: null,
  },
])(`the server's saved guesses for $case`, ({ cookie, requested, saved }) => {
  expect(findSavedPuzzle(cookie, toPuzzleNumber(requested)!)).toStrictEqual(
    saved,
  )
})

test(`each puzzle's progress survives the cookie's encoding`, () => {
  const progress = new Map([
    [3, { isSolved: true, guessCount: 5 }],
    [5, { isSolved: false, guessCount: 2 }],
  ])

  const encoded = encodeProgress(progress)

  expect(encoded).toBe(`3:s5..p2`)
  expect(decodeProgress(encoded)).toStrictEqual(progress)
})

test(`the cookie drops the oldest puzzles' progress to fit browsers' limit`, async () => {
  const progress = new Map(
    Array.from({ length: 2000 }, (_, index) => [
      index + 1,
      { isSolved: true, guessCount: 12 },
    ]),
  )
  const cookie = { ...COOKIE, progress: encodeProgress(progress) }

  const serialized = await serializePuzzleCookie(cookie, { secure: false })

  const [nameAndValue] = serialized.split(`;`)
  expect(nameAndValue!.length).toBeLessThanOrEqual(4096)
  const decoded = decodeProgress(
    (await parsePuzzleCookie(nameAndValue!))?.progress,
  )
  expect(decoded.has(2000)).toBe(true)
  expect(decoded.has(1)).toBe(false)
})

test(`a malformed progress leaves the rest of the cookie`, async () => {
  const cookie = await parsePuzzleCookie(
    await header({ ...COOKIE, progress: `3:x5` }),
  )

  expect(cookie).toStrictEqual(COOKIE)
})
