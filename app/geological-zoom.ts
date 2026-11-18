import type { Chronogram } from './chronogram.ts'

export type TimeScale = `zoomed` | `true`

type Interval = {
  name: string
  abbreviation: string
  // Mya at the interval's older and younger ends
  from: number
  to: number
  subintervals?: Interval[]
}

// Geological intervals from the International Chronostratigraphic Chart, in Mya
const ERAS: Interval[] = [
  { name: `Precambrian`, abbreviation: `Pc`, from: 4000, to: 539 },
  {
    name: `Paleozoic`,
    abbreviation: `Pz`,
    from: 539,
    to: 251.9,
    subintervals: [
      { name: `Cambrian`, abbreviation: `Cm`, from: 539, to: 485.4 },
      { name: `Ordovician`, abbreviation: `O`, from: 485.4, to: 443.8 },
      { name: `Silurian`, abbreviation: `S`, from: 443.8, to: 419.2 },
      { name: `Devonian`, abbreviation: `D`, from: 419.2, to: 358.9 },
      { name: `Carboniferous`, abbreviation: `C`, from: 358.9, to: 298.9 },
      { name: `Permian`, abbreviation: `P`, from: 298.9, to: 251.9 },
    ],
  },
  {
    name: `Mesozoic`,
    abbreviation: `Mz`,
    from: 251.9,
    to: 66,
    subintervals: [
      { name: `Triassic`, abbreviation: `T`, from: 251.9, to: 201.4 },
      { name: `Jurassic`, abbreviation: `J`, from: 201.4, to: 145 },
      { name: `Cretaceous`, abbreviation: `K`, from: 145, to: 66 },
    ],
  },
  {
    name: `Cenozoic`,
    abbreviation: `Cz`,
    from: 66,
    to: 0,
    subintervals: [
      {
        name: `Paleogene`,
        abbreviation: `Pg`,
        from: 66,
        to: 23,
        subintervals: [
          { name: `Paleocene`, abbreviation: `Pal`, from: 66, to: 56 },
          { name: `Eocene`, abbreviation: `Eo`, from: 56, to: 33.9 },
          { name: `Oligocene`, abbreviation: `Ol`, from: 33.9, to: 23 },
        ],
      },
      {
        name: `Neogene`,
        abbreviation: `N`,
        from: 23,
        to: 2.58,
        subintervals: [
          { name: `Miocene`, abbreviation: `Mi`, from: 23, to: 5.33 },
          { name: `Pliocene`, abbreviation: `Pli`, from: 5.33, to: 2.58 },
        ],
      },
      { name: `Quaternary`, abbreviation: `Q`, from: 2.58, to: 0 },
    ],
  },
]

// A column of the time axis. `x` and `width` are fractions of the plot's width
export type Column = {
  name: string
  abbreviation: string
  era: string
  // The column's index among its era's columns
  indexInEra: number
  // Whether the column is a whole era, or part of an expanded one
  isEra: boolean
  x: number
  width: number
}

export type ChronogramLayout = {
  columns: Column[]
  // Each Chronogram node's position: `x` as a fraction of the plot's width,
  // with the present at 1, and `y` in rows, with each leaf on its own row
  positions: { x: number; y: number }[]
  rows: number
  // Each era boundary's age, with its position
  ticks: { age: number; x: number }[]
}

// In the zoomed scale, a column's width grows with the splits inside it, and
// the column with the youngest split gets more still
const EMPTY_WEIGHT = 4
const SPLIT_WEIGHT = 30
const FOCUS_WEIGHT = 30

// The oldest column starts this much older than the oldest split, so the root
// has a short stem
const ROOT_MARGIN = 1.3

const contains = (interval: Interval, age: number): boolean =>
  age <= interval.from && age > interval.to

export const layOutChronogram = (
  chronogram: Chronogram,
  scale: TimeScale,
): ChronogramLayout => {
  const splitAges = chronogram
    .filter(node => node.kind === `split`)
    .map(({ age }) => age)
  const oldest = Math.max(0, ...splitAges)
  const youngest = Math.min(...splitAges)
  const count = (interval: Interval) =>
    splitAges.filter(age => contains(interval, age)).length

  // Expands an interval into its subintervals while two splits share it, so
  // they land in different columns or in one wide one
  const expand = (interval: Interval): Interval[] =>
    scale === `zoomed` && interval.subintervals && count(interval) >= 2
      ? interval.subintervals.flatMap(expand)
      : [interval]

  const columns = ERAS.filter(era => era.to < oldest || era.to === 0).flatMap(
    era =>
      expand(era)
        .filter(interval => interval.to < oldest || interval.to === 0)
        .map((interval, indexInEra) => ({ interval, era, indexInEra })),
  )
  const first = columns[0]!
  first.interval = {
    ...first.interval,
    from: Math.min(
      first.interval.from,
      Math.max(oldest * ROOT_MARGIN, first.interval.to + 1),
    ),
  }

  const weights = columns.map(({ interval }) =>
    scale === `true`
      ? interval.from - interval.to
      : EMPTY_WEIGHT +
        SPLIT_WEIGHT * count(interval) +
        (contains(interval, youngest) ? FOCUS_WEIGHT : 0),
  )
  const totalWeight = weights.reduce((total, weight) => total + weight, 0)
  let x = 0
  const laidOut = columns.map(({ interval, era, indexInEra }, index) => {
    const width = weights[index]! / totalWeight
    const column = { interval, x, width }
    x += width
    return {
      ...column,
      column: {
        name: interval.name,
        abbreviation: interval.abbreviation,
        era: era.name,
        indexInEra,
        isEra: interval.name === era.name,
        x: column.x,
        width,
      },
    }
  })

  const xOf = (age: number): number => {
    const column =
      laidOut.find(
        ({ interval }) => age <= interval.from && age >= interval.to,
      ) ?? laidOut[0]!
    const { from, to } = column.interval
    return column.x + (column.width * (from - age)) / (from - to)
  }

  const ticks = laidOut
    .filter(
      ({ column }, index) => laidOut[index + 1]?.column.era !== column.era,
    )
    .map(({ interval, x: columnX, width }) => ({
      age: interval.to,
      x: columnX + width,
    }))

  return {
    columns: laidOut.map(({ column }) => column),
    ...placeNodes(chronogram, xOf),
    ticks,
  }
}

// Lays out leaves one per row, in an order that puts the Answer's lineage last
// at every split, so older splits branch off above it. A split sits midway
// between its first and last child
const placeNodes = (
  chronogram: Chronogram,
  xOf: (age: number) => number,
): Pick<ChronogramLayout, `positions` | `rows`> => {
  const children = chronogram.map((): number[] => [])
  for (const [node, { parent }] of chronogram.entries()) {
    if (parent !== -1) {
      children[parent]!.push(node)
    }
  }
  const leadsToAnswer = new Uint8Array(chronogram.length)
  for (let node = chronogram.length - 1; node >= 0; node--) {
    const { kind, parent } = chronogram[node]!
    if (kind === `answer` || leadsToAnswer[node]) {
      leadsToAnswer[node] = 1
      if (parent !== -1) {
        leadsToAnswer[parent] = 1
      }
    }
  }

  const positions = chronogram.map(() => ({ x: 1, y: 0 }))
  let rows = 0
  const place = (node: number): void => {
    const nodeData = chronogram[node]!
    if (nodeData.kind !== `split`) {
      positions[node] = { x: 1, y: rows + 0.5 }
      rows++
      return
    }
    const ordered = children[node]!.toSorted(
      (first, second) => leadsToAnswer[first]! - leadsToAnswer[second]!,
    )
    for (const child of ordered) {
      place(child)
    }
    positions[node] = {
      x: xOf(nodeData.age),
      y: (positions[ordered[0]!]!.y + positions[ordered.at(-1)!]!.y) / 2,
    }
  }
  if (chronogram.length > 0) {
    place(0)
  }
  return { positions, rows }
}
