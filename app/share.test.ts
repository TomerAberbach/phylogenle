import { expect, test } from 'vitest'
import { formatMya } from './format.ts'
import { writeShareText } from './share.ts'

test(`the share text counts down the closest split after each closer guess`, () => {
  const text = writeShareText({
    puzzle: 214,
    splitAges: [1500, 465, 350, 350, 280, 250, 64, 62, 0],
    isSolved: true,
  })

  expect(text).toBe(
    `Phylogenle #214 · 9 guesses\n1,500 → 465 → 350 → 280 → 250 → 64 → 62 → ✅`,
  )
})

test(`an unsolved puzzle's share text ends at its closest split`, () => {
  const text = writeShareText({
    puzzle: 3,
    splitAges: [465, 1500],
    isSolved: false,
  })

  expect(text).toBe(`Phylogenle #3 · 2 guesses\n465`)
})

test(`a first-guess solve says one guess`, () => {
  const text = writeShareText({ puzzle: 5, splitAges: [16], isSolved: true })

  expect(text).toBe(`Phylogenle #5 · 1 guess\n✅`)
})

test.each([
  { age: 1500, text: `1,500` },
  { age: 62.4, text: `62` },
  { age: 5.33, text: `5.3` },
  { age: 0.254, text: `0.25` },
])(`$age Mya is written $text`, ({ age, text }) => {
  expect(formatMya(age)).toBe(text)
})
