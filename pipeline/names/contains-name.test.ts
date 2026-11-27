import { expect, test } from 'vitest'
import { containsName } from './contains-name.ts'

test.each([
  { text: `an owl of the night`, name: `Owls`, expected: true },
  {
    text: `small red-breasted robin`,
    name: `Robin (Erithacus)`,
    expected: true,
  },
  { text: `insects that can be social`, name: `Bees`, expected: false },
  { text: `bowls of fruit`, name: `Owls`, expected: false },
])(
  `whether "$text" contains $name is $expected`,
  ({ text, name, expected }) => {
    expect(containsName(text, name)).toBe(expected)
  },
)
