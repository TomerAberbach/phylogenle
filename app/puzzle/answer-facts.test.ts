import { expect, test } from 'vitest'
import { countRevealedFacts, findNextFactGuess } from './answer-facts.ts'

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

test.each([
  { facts: 1, next: 3 },
  { facts: 4, next: 11 },
  { facts: 5, next: null },
])(
  `with $facts answer facts revealed, guess $next reveals the next`,
  ({ facts, next }) => {
    expect(findNextFactGuess(facts)).toBe(next)
  },
)
