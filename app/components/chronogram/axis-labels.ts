import type { Era } from './geological-zoom.ts'

/**
 * Places the era brackets and the vertical column names, each with the plot
 * widths, in pixels, it shows at, so CSS can show the ones with room at any
 * width. An era's bracket carries its name once the name fits. An era split
 * into periods always has its bracket, so its periods read as one group, and
 * its periods have vertical names, as does an era until its name fits. A
 * column name needs `MIN_NAMED_COLUMN_WIDTH`
 */
export const layOutHeader = (eras: Era[]): Header => {
  const brackets: Header[`brackets`] = []
  const columnNames: Header[`columnNames`] = []
  for (const era of eras) {
    const labelFrom = (era.name.length * CHARACTER_WIDTH + 4) / era.width
    const isSplit = era.columns.length > 1
    brackets.push({
      x: era.x,
      width: era.width,
      label: era.name,
      labelFrom,
      bracketFrom: isSplit ? 0 : labelFrom,
    })
    for (const column of era.columns) {
      columnNames.push({
        x: column.x + column.width / 2,
        name: column.name,
        height: 8 + Math.ceil(column.name.length * CHARACTER_WIDTH),
        from: MIN_NAMED_COLUMN_WIDTH / column.width,
        until: isSplit ? Infinity : labelFrom,
      })
    }
  }
  return {
    brackets,
    columnNames,
    columnTop: COLUMN_TOP,
    nameTop: COLUMN_TOP + 6,
    heightWithoutNames: COLUMN_TOP + 4,
  }
}

/**
 * Places a tick at each column boundary, from left to right, with the plot
 * width, in pixels, from which it has room. The era boundaries go first, then
 * the present, then the period boundaries, newest first within each, so a
 * crowded axis keeps the boundaries that say the most. A tick has room once
 * it's `MIN_TICK_GAP` from every tick ahead of it in line
 */
export const layOutTicks = (
  eras: Era[],
): { age: number; x: number; from: number }[] => {
  const boundaries = eras
    .flatMap(era => era.columns)
    .map(column => ({ age: column.to, x: column.x + column.width }))
    .toSorted(
      (first, second) =>
        rankTick(first.age) - rankTick(second.age) || first.age - second.age,
    )
  return boundaries
    .map((boundary, index) => ({
      ...boundary,
      from: Math.max(
        0,
        ...boundaries
          .slice(0, index)
          .map(ahead => MIN_TICK_GAP / Math.abs(ahead.x - boundary.x)),
      ),
    }))
    .toSorted((first, second) => first.x - second.x)
}

/**
 * A tick's place in line for room on the axis: an era boundary, then the
 * present, then a period boundary
 */
const rankTick = (age: number): number =>
  ERA_BOUNDARY_AGES.has(age) ? 0 : age === 0 ? 1 : 2

/**
 * The labels above the branches. Across, in shares of the plot's width, so
 * they stay in place at any width. Down, in pixels from the plot's top. Each
 * shows at plot widths from `from`, and below `until`, in pixels
 */
type Header = {
  /** An era's bracket, and its name once the name fits */
  brackets: {
    x: number
    width: number
    label: string
    labelFrom: number
    bracketFrom: number
  }[]
  /**
   * A column's name, written vertically, centered on `x`, and how much taller
   * the header grows to fit it
   */
  columnNames: {
    x: number
    name: string
    height: number
    from: number
    until: number
  }[]
  /** Where the columns' shading starts */
  columnTop: number
  /** Where the column names start */
  nameTop: number
  /** The header's height when it shows no column names */
  heightWithoutNames: number
}

/** Where the columns' shading starts, below the era brackets */
const COLUMN_TOP = 20
/** Estimates of the width of a 10px label's characters */
const CHARACTER_WIDTH = 5.8
/** The narrowest column that gets a vertical name */
const MIN_NAMED_COLUMN_WIDTH = 12
/** The narrowest gap between two tick labels */
const MIN_TICK_GAP = 28
/** The boundaries between eras, whose ticks take room first */
const ERA_BOUNDARY_AGES: ReadonlySet<number> = new Set([66, 251.9, 539])
