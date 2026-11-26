import { expect, test } from 'vitest'
import { countRevealedFacts } from './answer-facts.ts'

test.each([
  { guesses: 0, facts: 0 },
  { guesses: 1, facts: 1 },
  { guesses: 2, facts: 1 },
  { guesses: 3, facts: 2 },
  { guesses: 4, facts: 2 },
  { guesses: 5, facts: 3 },
  { guesses: 7, facts: 3 },
  { guesses: 8, facts: 4 },
  { guesses: 10, facts: 4 },
  { guesses: 11, facts: 5 },
  { guesses: 30, facts: 5 },
])(
  `$guesses counted guesses reveal $facts answer facts`,
  ({ guesses, facts }) => {
    expect(countRevealedFacts(guesses)).toBe(facts)
  },
)
