import { expect, test } from 'vitest'
import { parsePuzzleCookie } from './puzzle-cookie.ts'

const COOKIE = {
  timeZone: `Europe/Paris`,
  timeScale: `zoomed`,
  puzzle: 3,
  saved: { guesses: [1, 2], status: `playing`, mode: `default` },
}

const header = (value: unknown) =>
  `other=1; phylogenle=${encodeURIComponent(JSON.stringify(value))}`

test(`the cookie is read from among the request's cookies`, () => {
  expect(parsePuzzleCookie(header(COOKIE))).toStrictEqual(COOKIE)
})

test.each([
  { case: `no cookie`, cookieHeader: null },
  { case: `another site's cookie`, cookieHeader: `other=1` },
  { case: `a cookie that isn't JSON`, cookieHeader: `phylogenle=%7B` },
  {
    case: `a cookie with bad guesses`,
    cookieHeader: header({
      ...COOKIE,
      saved: { ...COOKIE.saved, guesses: [`x`] },
    }),
  },
  {
    case: `a cookie for a puzzle before the first`,
    cookieHeader: header({ ...COOKIE, puzzle: 0 }),
  },
])(`a request with $case has no cookie`, ({ cookieHeader }) => {
  expect(parsePuzzleCookie(cookieHeader)).toBeNull()
})
