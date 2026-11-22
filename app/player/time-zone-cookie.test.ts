import { expect, test } from 'vitest'
import { readTimeZoneCookie } from './time-zone-cookie.ts'

test.each([
  {
    case: `the cookie among others`,
    header: `a=1; tz=America%2FNew_York; b=2`,
    timeZone: `America/New_York`,
  },
  { case: `no cookie header`, header: null, timeZone: `UTC` },
  { case: `no time zone cookie`, header: `xtz=Asia%2FTokyo`, timeZone: `UTC` },
  {
    case: `a value that doesn't decode`,
    header: `tz=%E0%A4%A`,
    timeZone: `UTC`,
  },
])(`a request with $case renders in $timeZone`, ({ header, timeZone }) => {
  expect(readTimeZoneCookie(header)).toBe(timeZone)
})
