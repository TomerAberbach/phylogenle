import { expect, test } from 'vitest'
import { closenessOf, findClosestMiss } from './closeness.ts'

test.each([
  { splitAge: 1000, closeness: 0 },
  { splitAge: 999, closeness: 1 },
  { splitAge: 400, closeness: 1 },
  { splitAge: 350, closeness: 2 },
  { splitAge: 150, closeness: 3 },
  { splitAge: 62, closeness: 4 },
])(
  `a split $splitAge Mya ago has closeness $closeness`,
  ({ splitAge, closeness }) => {
    expect(closenessOf(splitAge)).toBe(closeness)
  },
)

const miss = (name: string, splitAge: number, isInsideAnswer = false) => ({
  name,
  splitAge,
  isInsideAnswer,
})

test.each([
  {
    case: `the youngest split`,
    misses: [miss(`Fishes`, 435), miss(`Bees`, 112), miss(`Ants`, 179)],
    closest: `Bees`,
  },
  {
    case: `the earliest of a tie`,
    misses: [miss(`Mammals`, 652), miss(`Birds`, 652)],
    closest: `Mammals`,
  },
  {
    case: `a miss inside the answer over an earlier one it ties`,
    misses: [miss(`Wasps`, 112), miss(`Honey bees`, 112, true)],
    closest: `Honey bees`,
  },
])(`the closest miss is $case`, ({ misses, closest }) => {
  expect(findClosestMiss(misses).name).toBe(closest)
})
