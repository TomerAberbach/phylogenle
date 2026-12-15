import { expect, test } from 'vitest'
import { scheduleAnswers } from './answer-schedule.ts'

const PLANTS = new Set([11, 12, 13, 14])
const ANIMALS = [21, 22, 23, 24, 25, 26]

/** Shuffles nothing, so tests can state the order */
const OPTIONS = {
  pool: [...PLANTS, ...ANIMALS],
  previous: [],
  keepThrough: 0,
  servedThrough: 0,
  mustReplace: () => false,
  isGuessable: () => true,
  isPlant: (ott: number) => PLANTS.has(ott),
  randomInt: (max: number) => max - 1,
}

const markPlants = (schedule: number[]): string =>
  schedule.map(ott => (PLANTS.has(ott) ? `P` : `-`)).join(``)

test.each([
  { draw: `lowest`, randomInt: () => 0 },
  { draw: `highest`, randomInt: (max: number) => max - 1 },
])(
  `with the $draw draws, no two plants are in a row, nor more than three others`,
  ({ randomInt }) => {
    const schedule = scheduleAnswers({
      ...OPTIONS,
      previous: [11],
      keepThrough: 1,
      randomInt,
    })

    expect(markPlants(schedule)).not.toMatch(/PP|-{4}/u)
  },
)

test(`every answer is scheduled when plants outnumber the others`, () => {
  const pool = [...PLANTS, 21]

  const schedule = scheduleAnswers({ ...OPTIONS, pool })

  expect(new Set(schedule.slice(0, pool.length))).toStrictEqual(new Set(pool))
})

test.each([
  {
    scenario: `a plant by a plant`,
    previous: [21, 11, 22],
    barred: 11,
    expected: [21, 12, 22],
  },
  {
    scenario: `another answer by one that isn't a plant`,
    previous: [21, 11, 22],
    barred: 22,
    expected: [21, 11, 23],
  },
  {
    scenario: `a plant by a never scheduled answer when every plant was scheduled`,
    previous: [11, 12, 13, 14],
    barred: 11,
    expected: [21, 12, 13, 14],
  },
])(
  `a kept answer to replace is replaced: $scenario`,
  ({ previous, barred, expected }) => {
    const schedule = scheduleAnswers({
      ...OPTIONS,
      pool: OPTIONS.pool.filter(ott => ott !== barred),
      previous,
      keepThrough: previous.length,
      mustReplace: ott => ott === barred,
    })

    expect(schedule.slice(0, previous.length)).toStrictEqual(expected)
  },
)
