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

// An Interval drawn on the time axis. `x` and `width` are fractions of the
// plot's width
type Column = {
  name: string
  abbreviation: string
  x: number
  width: number
}

// An era on the time axis, drawn as one Column or split into several
export type Era = Column & { columns: Column[]; to: number }

export type ChronogramLayout = {
  eras: Era[]
  // Each Chronogram node's position: `x` as a fraction of the plot's width,
  // with the present at 1, and `y` in rows, with each leaf on its own row
  positions: { x: number; y: number }[]
  rows: number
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
  const intervals = chooseIntervals(splitAges, scale)
  const weights = intervals.map(({ interval }) =>
    weighInterval(interval, splitAges, scale),
  )
  const eras = placeColumns(intervals, weights)
  return { eras, ...placeNodes(chronogram, createScale(eras, intervals)) }
}

// Each era older than the youngest split, or the present's, with the
// Intervals it's drawn as. In the zoomed scale, an Interval that two splits
// share is split into its subintervals, so they land in different columns or
// in one wide one. The oldest column starts a little older than the oldest
// split
const chooseIntervals = (splitAges: number[], scale: TimeScale) => {
  const oldest = Math.max(0, ...splitAges)
  const count = (interval: Interval) =>
    splitAges.filter(age => contains(interval, age)).length
  const expand = (interval: Interval): Interval[] =>
    scale === `zoomed` && interval.subintervals && count(interval) >= 2
      ? interval.subintervals.flatMap(expand)
      : [interval]
  const intervals = ERAS.flatMap(era =>
    expand(era)
      .filter(interval => interval.to < oldest || interval.to === 0)
      .map(interval => ({ interval, era })),
  )
  const first = intervals[0]!
  first.interval = {
    ...first.interval,
    from: Math.min(
      first.interval.from,
      Math.max(oldest * ROOT_MARGIN, first.interval.to + 1),
    ),
  }
  return intervals
}

const weighInterval = (
  interval: Interval,
  splitAges: number[],
  scale: TimeScale,
): number => {
  if (scale === `true`) {
    return interval.from - interval.to
  }
  const splits = splitAges.filter(age => contains(interval, age))
  const youngest = Math.min(...splitAges)
  return (
    EMPTY_WEIGHT +
    SPLIT_WEIGHT * splits.length +
    (contains(interval, youngest) ? FOCUS_WEIGHT : 0)
  )
}

// Gives each Interval its share of the width, and groups them by era
const placeColumns = (
  intervals: { interval: Interval; era: Interval }[],
  weights: number[],
): Era[] => {
  const totalWeight = weights.reduce((total, weight) => total + weight, 0)
  const eras: Era[] = []
  let x = 0
  for (const [index, { interval, era }] of intervals.entries()) {
    const width = weights[index]! / totalWeight
    const column = {
      name: interval.name,
      abbreviation: interval.abbreviation,
      x,
      width,
    }
    const current = eras.at(-1)
    if (current?.name === era.name) {
      current.columns.push(column)
      current.width += width
    } else {
      eras.push({
        name: era.name,
        abbreviation: era.abbreviation,
        to: era.to,
        x,
        width,
        columns: [column],
      })
    }
    x += width
  }
  return eras
}

// The x of an age: its column's x plus its share of the column's span
const createScale = (
  eras: Era[],
  intervals: { interval: Interval }[],
): ((age: number) => number) => {
  const columns = eras.flatMap(era => era.columns)
  return age => {
    const index = Math.max(
      0,
      intervals.findIndex(
        ({ interval }) => age <= interval.from && age >= interval.to,
      ),
    )
    const { from, to } = intervals[index]!.interval
    const { x, width } = columns[index]!
    return x + (width * (from - age)) / (from - to)
  }
}

// Puts each leaf on its own row in the order the Chronogram lists them, which
// is depth first, and each split midway between its first and last child
const placeNodes = (
  chronogram: Chronogram,
  xOf: (age: number) => number,
): Pick<ChronogramLayout, `positions` | `rows`> => {
  const positions = chronogram.map(() => ({ x: 1, y: 0 }))
  let rows = 0
  for (const [node, { kind }] of chronogram.entries()) {
    if (kind !== `split`) {
      positions[node]!.y = rows + 0.5
      rows++
    }
  }
  const firstChildren = new Int32Array(chronogram.length).fill(-1)
  const lastChildren = new Int32Array(chronogram.length).fill(-1)
  for (const [node, { parent }] of chronogram.entries()) {
    if (parent !== -1) {
      if (firstChildren[parent] === -1) {
        firstChildren[parent] = node
      }
      lastChildren[parent] = node
    }
  }
  for (let node = chronogram.length - 1; node >= 0; node--) {
    const nodeData = chronogram[node]!
    if (nodeData.kind === `split`) {
      positions[node] = {
        x: xOf(nodeData.age),
        y:
          (positions[firstChildren[node]!]!.y +
            positions[lastChildren[node]!]!.y) /
          2,
      }
    }
  }
  return { positions, rows }
}
