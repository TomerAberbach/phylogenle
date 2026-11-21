import type { Era } from './geological-zoom.ts'

/**
 * Places the era brackets and the vertical column names. Every era whose name
 * fits gets a bracket with its name. An era split into periods always gets
 * one, so its periods read as one group, and its periods get vertical names,
 * as does an era too narrow for its name. Without room for the names, only the
 * brackets stay, leaving the room to the branches
 */
export const layOutHeader = (
  eras: Era[],
  plotWidth: number,
  showsColumnNames: boolean,
): Header => {
  const brackets: Header[`brackets`] = []
  const columnNames: Header[`columnNames`] = []
  for (const era of eras) {
    const width = era.width * plotWidth
    const fits = era.name.length * CHARACTER_WIDTH <= width - 4
    const isSplit = era.columns.length > 1
    if (fits || isSplit) {
      brackets.push({
        x: era.x,
        width: era.width,
        label: fits ? era.name : ``,
      })
    }
    if ((isSplit || !fits) && showsColumnNames) {
      for (const column of era.columns) {
        const columnWidth = column.width * plotWidth
        if (columnWidth >= MIN_NAMED_COLUMN_WIDTH) {
          columnNames.push({
            x: column.x + column.width / 2,
            y: COLUMN_TOP + 6,
            name: column.name,
          })
        }
      }
    }
  }
  const longestName = Math.max(0, ...columnNames.map(({ name }) => name.length))
  return {
    brackets,
    columnNames,
    columnTop: COLUMN_TOP,
    height:
      longestName === 0
        ? COLUMN_TOP + 4
        : COLUMN_TOP + 12 + Math.ceil(longestName * CHARACTER_WIDTH),
  }
}

/**
 * Places a tick at each column boundary that has room, from left to right.
 * The era boundaries go first, then the present, then the period boundaries,
 * newest first within each, so a crowded axis keeps the boundaries that say
 * the most
 */
export const layOutTicks = (
  eras: Era[],
  plotWidth: number,
): { age: number; x: number }[] => {
  const boundaries = eras
    .flatMap(era => era.columns)
    .map(column => ({ age: column.to, x: column.x + column.width }))
  const ticks: { age: number; x: number }[] = []
  for (const boundary of boundaries.toSorted(
    (first, second) =>
      rankTick(first.age) - rankTick(second.age) || first.age - second.age,
  )) {
    if (
      ticks.every(
        tick => Math.abs(tick.x - boundary.x) * plotWidth >= MIN_TICK_GAP,
      )
    ) {
      ticks.push(boundary)
    }
  }
  return ticks.toSorted((first, second) => first.x - second.x)
}

/**
 * A tick's place in line for room on the axis: an era boundary, then the
 * present, then a period boundary
 */
const rankTick = (age: number): number =>
  ERA_BOUNDARY_AGES.has(age) ? 0 : age === 0 ? 1 : 2

/**
 * The labels above the branches. Across, in shares of the plot's width, so
 * they stay in place at any width. Down, in pixels from the plot's top
 */
type Header = {
  /** An era's bracket, labeled with its name when the name fits */
  brackets: { x: number; width: number; label: string }[]
  /** A column's name, written vertically, centered on `x` */
  columnNames: { x: number; y: number; name: string }[]
  /** Where the columns' shading starts */
  columnTop: number
  height: number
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
