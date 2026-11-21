import { expect, test } from 'vitest'
import type { Chronogram } from '../../game/chronogram.ts'
import { layOutChronogram } from './geological-zoom.ts'

/**
 * Guesses that split from the Answer 1500, 64, and 62 Mya, listed depth first
 * with the Answer's lineage last, as the server sends them
 */
const CHRONOGRAM: Chronogram = [
  { kind: `split`, parent: -1, age: 1500 },
  { kind: `miss`, parent: 0, miss: 0 },
  { kind: `split`, parent: 0, age: 64 },
  { kind: `miss`, parent: 2, miss: 1 },
  { kind: `split`, parent: 2, age: 62 },
  { kind: `miss`, parent: 4, miss: 2 },
  { kind: `answer`, parent: 4 },
]

/** A node's position */
const pick = ({ x, y }: { x: number; y: number }) => ({ x, y })

const zoomedColumnNames = () =>
  layOutChronogram(CHRONOGRAM, `zoomed`).eras.flatMap(({ columns }) =>
    columns.map(({ name }) => name),
  )

test(`the zoomed scale spreads close splits further apart than the true scale`, () => {
  const zoomed = layOutChronogram(CHRONOGRAM, `zoomed`)
  const trueScale = layOutChronogram(CHRONOGRAM, `true`)

  const gap = ({ nodes }: { nodes: { x: number }[] }) =>
    nodes[4]!.x - nodes[2]!.x
  expect(gap(zoomed)).toBeGreaterThan(0.05)
  expect(gap(zoomed)).toBeGreaterThan(gap(trueScale) * 5)
})

test(`the zoomed scale splits an era holding two splits into its periods`, () => {
  expect(zoomedColumnNames()).toContain(`Paleocene`)
  expect(zoomedColumnNames()).not.toContain(`Cenozoic`)
})

test(`the true scale sizes each era by how long it lasted`, () => {
  const { eras } = layOutChronogram(CHRONOGRAM, `true`)

  const width = (name: string) => eras.find(era => era.name === name)!.width
  expect(width(`Paleozoic`) / width(`Cenozoic`)).toBeCloseTo(287.1 / 66)
})

test(`every tip is at the present, one row each, in the listed order`, () => {
  const { nodes, rows } = layOutChronogram(CHRONOGRAM, `zoomed`)

  expect(rows).toBe(4)
  expect([1, 3, 5, 6].map(index => pick(nodes[index]!))).toStrictEqual([
    { x: 1, y: 0.5 },
    { x: 1, y: 1.5 },
    { x: 1, y: 2.5 },
    { x: 1, y: 3.5 },
  ])
})

test(`a split is midway between its first and last child`, () => {
  const { nodes } = layOutChronogram(CHRONOGRAM, `zoomed`)

  expect(nodes[4]!.y).toBe(3)
})

test(`eras older than the oldest split are left off the axis`, () => {
  const chronogram: Chronogram = [
    { kind: `split`, parent: -1, age: 62 },
    { kind: `miss`, parent: 0, miss: 0 },
    { kind: `answer`, parent: 0 },
  ]

  const { eras } = layOutChronogram(chronogram, `zoomed`)

  expect(eras.map(({ name }) => name)).toStrictEqual([`Cenozoic`])
})

test(`the oldest split in the tree of life has a stem before it`, () => {
  const chronogram: Chronogram = [
    { kind: `split`, parent: -1, age: 4247 },
    { kind: `miss`, parent: 0, miss: 0 },
    { kind: `answer`, parent: 0 },
  ]

  const { nodes } = layOutChronogram(chronogram, `zoomed`)

  expect(nodes[0]!.x).toBeGreaterThan(0)
})
