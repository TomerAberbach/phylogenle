import { CLOSENESS_CLASSES } from './closeness-classes.ts'
import type { ChronogramNode } from '~/chronogram.ts'
import { closenessOf } from '~/closeness.ts'
import { formatMya } from '~/format.ts'
import type { PuzzleView } from '~/game.ts'
import { layOutChronogram } from '~/geological-zoom.ts'
import type { Column, TimeScale } from '~/geological-zoom.ts'

const ROW_HEIGHT = 44
const HEADER_HEIGHT = 34
// The tree takes this share of the width, and the Guesses' labels the rest
const PLOT_SHARE = 0.6
// An estimate of the tree's width on a phone, for choosing between a column's
// name and its abbreviation
const PLOT_WIDTH_ESTIMATE = 200
const CHARACTER_WIDTH_ESTIMATE = 6

const percent = (fraction: number) => `${fraction * PLOT_SHARE * 100}%`

// The Chronogram drawn over geological time, with a label for each Guess and
// one for the hidden Answer
export const ChronogramView = ({
  view,
  scale,
}: {
  view: PuzzleView
  scale: TimeScale
}) => {
  const { chronogram } = view
  const { columns, positions, rows, ticks } = layOutChronogram(
    chronogram,
    scale,
  )
  const answerLineage = findAnswerLineage(chronogram)
  const plotHeight = rows * ROW_HEIGHT

  return (
    <div
      className='relative w-full'
      style={{ height: HEADER_HEIGHT + plotHeight + 20 }}
    >
      <ColumnBands columns={columns} height={HEADER_HEIGHT + plotHeight} />
      <svg
        aria-hidden
        className='absolute left-0'
        style={{ top: HEADER_HEIGHT, width: percent(1), height: plotHeight }}
        viewBox={`0 0 1000 ${plotHeight}`}
        preserveAspectRatio='none'
      >
        {chronogram.map((node, index) => {
          if (node.parent === -1) {
            return null
          }
          const from = positions[node.parent]!
          const to = positions[index]!
          const isOnLineage = answerLineage.has(index)
          return (
            <path
              key={index}
              d={`M ${from.x * 1000} ${from.y * ROW_HEIGHT} V ${to.y * ROW_HEIGHT} H ${to.x * 1000}`}
              fill='none'
              className={isOnLineage ? `stroke-accent` : `stroke-muted`}
              strokeWidth={isOnLineage ? 3 : 2}
              vectorEffect='non-scaling-stroke'
            />
          )
        })}
        {positions[0] && chronogram[0]?.kind === `split` ? (
          <path
            d={`M 0 ${positions[0].y * ROW_HEIGHT} H ${positions[0].x * 1000}`}
            className='stroke-accent'
            strokeWidth={3}
            vectorEffect='non-scaling-stroke'
          />
        ) : null}
      </svg>
      {chronogram.map((node, index) =>
        node.kind === `split` ? null : (
          <LeafLabel
            key={index}
            node={node}
            view={view}
            top={HEADER_HEIGHT + (positions[index]!.y - 0.5) * ROW_HEIGHT}
          />
        ),
      )}
      {spaceTicks(ticks).map(({ age, x }) => (
        <span
          key={age}
          className='absolute -translate-x-1/2 font-mono text-xs text-muted'
          style={{ left: percent(x), top: HEADER_HEIGHT + plotHeight + 2 }}
        >
          {age === 0 ? `now` : formatMya(age)}
        </span>
      ))}
    </div>
  )
}

// The narrowest gap between tick labels, as a share of the tree's width
const MIN_TICK_GAP = 0.14

// Keeps the ticks whose labels have room, from the present back, since recent
// boundaries are nearest the Guesses that matter most
const spaceTicks = <Tick extends { x: number }>(ticks: Tick[]): Tick[] => {
  const kept: Tick[] = []
  for (const tick of ticks.toReversed()) {
    if (kept.length === 0 || kept.at(-1)!.x - tick.x >= MIN_TICK_GAP) {
      kept.push(tick)
    }
  }
  return kept
}

// Every node on the path from the root to the Answer's leaf, or to the Guess
// that solved the Puzzle
const findAnswerLineage = (chronogram: ChronogramNode[]): Set<number> => {
  const solved = chronogram.findLastIndex(node => node.kind === `guess`)
  let node = chronogram.findIndex(({ kind }) => kind === `answer`)
  if (node === -1) {
    node = solved
  }
  const lineage = new Set<number>()
  for (; node !== -1; node = chronogram[node]!.parent) {
    lineage.add(node)
  }
  return lineage
}

const ColumnBands = ({
  columns,
  height,
}: {
  columns: Column[]
  height: number
}) => {
  const eras = groupEras(columns)
  return (
    <>
      {columns.map(column => (
        <div
          key={column.name}
          aria-hidden
          className={`absolute top-0 ${
            eras.findIndex(({ name }) => name === column.era) % 2 === 0
              ? column.indexInEra % 2 === 0
                ? `bg-era`
                : `bg-era-alt`
              : column.indexInEra % 2 === 0
                ? `bg-white`
                : `bg-paper`
          }`}
          style={{
            left: percent(column.x),
            width: percent(column.width),
            height,
          }}
        />
      ))}
      {eras.map(era => (
        <span
          key={era.name}
          className='absolute top-0.5 overflow-hidden text-center text-xs font-medium whitespace-nowrap text-ink'
          style={{ left: percent(era.x), width: percent(era.width) }}
        >
          {fitLabel(era)}
        </span>
      ))}
      {columns
        .filter(({ isEra }) => !isEra)
        .map(column => (
          <span
            key={column.name}
            className='absolute top-4 overflow-hidden text-center text-xs whitespace-nowrap text-muted'
            style={{ left: percent(column.x), width: percent(column.width) }}
          >
            {fitLabel(column)}
          </span>
        ))}
    </>
  )
}

const groupEras = (columns: Column[]) => {
  const eras: {
    name: string
    abbreviation: string
    x: number
    width: number
  }[] = []
  for (const column of columns) {
    const era = eras.at(-1)
    if (era?.name === column.era) {
      era.width += column.width
    } else {
      eras.push({
        name: column.era,
        abbreviation: column.isEra ? column.abbreviation : ``,
        x: column.x,
        width: column.width,
      })
    }
  }
  return eras
}

// The name when it fits the column, else the abbreviation, else nothing
const fitLabel = ({
  name,
  abbreviation,
  width,
}: {
  name: string
  abbreviation: string
  width: number
}): string => {
  const room = width * PLOT_WIDTH_ESTIMATE
  if (name.length * CHARACTER_WIDTH_ESTIMATE + 4 <= room) {
    return name
  }
  return abbreviation.length * CHARACTER_WIDTH_ESTIMATE + 4 <= room
    ? abbreviation
    : ``
}

const LeafLabel = ({
  node,
  view,
  top,
}: {
  node: Exclude<ChronogramNode, { kind: `split` }>
  view: PuzzleView
  top: number
}) => {
  const position = {
    top: top + 3,
    left: `calc(${PLOT_SHARE * 100}% + 8px)`,
    right: 0,
    height: ROW_HEIGHT - 6,
  }
  if (node.kind === `answer`) {
    return (
      <div
        className='absolute flex items-center gap-1.5 rounded-lg border-2 border-dashed border-accent bg-accent-soft px-2 text-accent'
        style={position}
      >
        <span className='font-bold'>?</span>
        <span className='truncate text-xs font-medium'>today’s clade</span>
      </div>
    )
  }
  const guess = view.guesses[node.guess]!
  const isAnswer =
    view.answer !== null && node.guess === view.guesses.length - 1
  return (
    <div
      className={`absolute flex flex-col justify-center overflow-hidden rounded-lg px-2 ${
        isAnswer
          ? `bg-ink text-white`
          : CLOSENESS_CLASSES[closenessOf(guess.splitAge)]
      }`}
      style={position}
    >
      <span className='truncate text-sm leading-tight font-medium'>
        {guess.name}
      </span>
      <span className='font-mono text-xs leading-tight'>
        {isAnswer ? `today’s clade` : `${formatMya(guess.splitAge)} mya`}
      </span>
    </div>
  )
}
