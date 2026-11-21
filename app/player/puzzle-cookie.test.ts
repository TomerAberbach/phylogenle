import { createCookie } from 'react-router'
import { expect, test } from 'vitest'
import { parsePuzzleCookie } from './puzzle-cookie.ts'

const COOKIE = {
  timeZone: `Europe/Paris`,
  timeScale: `zoomed`,
  puzzle: 3,
  saved: { guesses: [1, 2], status: `playing`, mode: `default` },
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
      saved: { ...COOKIE.saved, guesses: [`x`] },
    }),
  },
  {
    case: `a cookie for a puzzle before the first`,
    cookieHeader: await header({ ...COOKIE, puzzle: 0 }),
  },
])(`a request with $case has no cookie`, async ({ cookieHeader }) => {
  await expect(parsePuzzleCookie(cookieHeader)).resolves.toBeNull()
})
