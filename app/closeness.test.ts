import { expect, test } from 'vitest'
import { closenessOf } from './closeness.ts'

test.each([
  { splitAge: 4000, closeness: 0 },
  { splitAge: 1000, closeness: 0 },
  { splitAge: 999, closeness: 1 },
  { splitAge: 400, closeness: 1 },
  { splitAge: 350, closeness: 2 },
  { splitAge: 150, closeness: 3 },
  { splitAge: 62, closeness: 4 },
  { splitAge: 0, closeness: 4 },
])(
  `a split $splitAge Mya ago has closeness $closeness`,
  ({ splitAge, closeness }) => {
    expect(closenessOf(splitAge)).toBe(closeness)
  },
)
