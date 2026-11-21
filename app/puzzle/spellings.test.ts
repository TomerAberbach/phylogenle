import { expect, test } from 'vitest'
import { spellings } from './spellings.ts'

test.each([
  { name: `Owl`, spelling: `owls` },
  { name: `Owls`, spelling: `owl` },
  { name: `Fly`, spelling: `flies` },
  { name: `Flies`, spelling: `fly` },
  { name: `Fox`, spelling: `foxes` },
])(`$name has the spelling $spelling`, ({ name, spelling }) => {
  expect(spellings(name)).toContain(spelling)
})
