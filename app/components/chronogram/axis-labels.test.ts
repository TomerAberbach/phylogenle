import { expect, test } from 'vitest'
import { layOutHeader, layOutTicks } from './axis-labels.ts'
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

/** The ages of the ticks that show on a plot this many pixels wide */
const ticksAt = (plotWidth: number): number[] =>
  layOutTicks(ERAS)
    .filter(({ from }) => from <= plotWidth)
    .map(({ age }) => age)

test(`every column boundary with room gets a tick`, () => {
  expect(ticksAt(1000)).toStrictEqual([145, 66, 0])
})

test(`an era boundary keeps its tick over the present beside it`, () => {
  expect(ticksAt(200)).toStrictEqual([145, 66])
})

test.each([
  { plotWidth: 300, shows: true },
  { plotWidth: 40, shows: false },
])(
  `an era's name shows on its bracket when it fits: $plotWidth px`,
  ({ plotWidth, shows }) => {
    const mesozoic = layOutHeader(ERAS).brackets[0]!

    expect(mesozoic.labelFrom <= plotWidth).toBe(shows)
  },
)

test(`an unsplit era's column name shows only until the era's name fits`, () => {
  const { brackets, columnNames } = layOutHeader(ERAS)
  const cenozoicName = columnNames.find(({ name }) => name === `Cenozoic`)!

  expect(cenozoicName.until).toBe(brackets[1]!.labelFrom)
  expect(brackets[1]!.bracketFrom).toBe(brackets[1]!.labelFrom)
})
