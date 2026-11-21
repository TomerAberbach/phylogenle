import { expect, test } from 'vitest'
import { layOutTicks } from './axis-labels.ts'
import type { Era } from './geological-zoom.ts'

/** The Jurassic and Cretaceous, then a narrow Cenozoic without splits */
const ERAS: Era[] = [
  {
    name: `Mesozoic`,
    from: 251.9,
    to: 66,
    x: 0,
    width: 0.95,
    columns: [
      { name: `Jurassic`, from: 201.4, to: 145, x: 0, width: 0.45 },
      { name: `Cretaceous`, from: 145, to: 66, x: 0.45, width: 0.5 },
    ],
  },
  {
    name: `Cenozoic`,
    from: 66,
    to: 0,
    x: 0.95,
    width: 0.05,
    columns: [{ name: `Cenozoic`, from: 66, to: 0, x: 0.95, width: 0.05 }],
  },
]

test(`every column boundary with room gets a tick`, () => {
  const ticks = layOutTicks(ERAS, 1000)

  expect(ticks.map(({ age }) => age)).toStrictEqual([145, 66, 0])
})

test(`an era boundary keeps its tick over the present beside it`, () => {
  const ticks = layOutTicks(ERAS, 200)

  expect(ticks.map(({ age }) => age)).toStrictEqual([145, 66])
})
