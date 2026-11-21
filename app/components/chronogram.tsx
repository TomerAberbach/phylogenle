import { CLOSENESS_CLASSES } from './closeness-classes.ts'
import type { Chronogram, ChronogramNode } from '~/chronogram.ts'
import { closenessOf } from '~/closeness.ts'
import { formatMya } from '~/format.ts'
import type { PuzzleView } from '~/game.ts'
import { layOutChronogram } from '~/geological-zoom.ts'
import type { Era, TimeScale } from '~/geological-zoom.ts'

const ROW_HEIGHT = 44
const HEADER_HEIGHT = 34
const TICK_HEIGHT = 20
/** The tree takes this share of the width, and the Guesses' labels the rest */
const PLOT_SHARE = 0.6
/**
 * An estimate of the tree's width on a phone, for choosing between a column's
 * name and its abbreviation
 */
const PLOT_WIDTH_ESTIMATE = 200
const CHARACTER_WIDTH_ESTIMATE = 6
/** The narrowest gap between tick labels, as a share of the tree's width */
const MIN_TICK_GAP = 0.14

const percent = (fraction: number) => `${fraction * PLOT_SHARE * 100}%`

/**
 * The Chronogram drawn over geological time, with a label for each Miss and
 * one for the Answer
 */
export const ChronogramView = ({
  view,
  scale,
  isToday,
}: {
  view: PuzzleView
  scale: TimeScale
  isToday: boolean
}) => {
  const { chronogram } = view
  const { eras, positions, rows } = layOutChronogram(chronogram, scale)
  const plotHeight = rows * ROW_HEIGHT

  return (
    <div
      className='relative w-full'
      style={{ height: HEADER_HEIGHT + plotHeight + TICK_HEIGHT }}
    >
      <EraColumns eras={eras} height={HEADER_HEIGHT + plotHeight} />
      <Branches
        chronogram={chronogram}
        positions={positions}
        height={plotHeight}
      />
      {chronogram.map((node, index) =>
        node.kind === `split` ? null : (
          <LeafLabel
            key={index}
            node={node}
            view={view}
            isToday={isToday}
            top={HEADER_HEIGHT + (positions[index]!.y - 0.5) * ROW_HEIGHT}
          />
        ),
      )}
      <TickLabels eras={eras} top={HEADER_HEIGHT + plotHeight + 2} />
    </div>
  )
}

/**
 * Draws each branch as an elbow from its parent. The Answer's lineage, from
 * the root to the Answer's leaf, is drawn thicker in the accent color
 */
const Branches = ({
  chronogram,
  positions,
  height,
}: {
  chronogram: Chronogram
  positions: { x: number; y: number }[]
  height: number
}) => {
  const lineage = new Set<number>()
  for (
    let node = chronogram.findIndex(({ kind }) => kind === `answer`);
    node !== -1;
    node = chronogram[node]!.parent
  ) {
    lineage.add(node)
  }
  const root = positions[0]!
  return (
    <svg
      aria-hidden
      className='absolute left-0'
      style={{ top: HEADER_HEIGHT, width: percent(1), height }}
      viewBox={`0 0 1000 ${height}`}
      preserveAspectRatio='none'
    >
      {chronogram.map(({ parent }, node) => {
        if (parent === -1) {
          return null
        }
        const from = positions[parent]!
        const to = positions[node]!
        const isOnLineage = lineage.has(node)
        return (
          <path
            key={node}
            d={`M ${from.x * 1000} ${from.y * ROW_HEIGHT} V ${to.y * ROW_HEIGHT} H ${to.x * 1000}`}
            fill='none'
            className={isOnLineage ? `stroke-accent` : `stroke-muted`}
            strokeWidth={isOnLineage ? 3 : 2}
            vectorEffect='non-scaling-stroke'
          />
        )
      })}
      {chronogram[0]?.kind === `split` ? (
        <path
          d={`M 0 ${root.y * ROW_HEIGHT} H ${root.x * 1000}`}
          className='stroke-accent'
          strokeWidth={3}
          vectorEffect='non-scaling-stroke'
        />
      ) : null}
    </svg>
  )
}

/**
 * Spelled out so Tailwind finds the class names. Eras alternate between the
 * two pairs, and an era's columns alternate within its pair
 */
const BAND_CLASSES = [
  [`bg-era`, `bg-era-alt`],
  [`bg-white`, `bg-paper`],
] as const

const EraColumns = ({ eras, height }: { eras: Era[]; height: number }) => (
  <>
    {eras.map((era, eraIndex) =>
      era.columns.map((column, columnIndex) => (
        <div
          key={column.name}
          aria-hidden
          className={`absolute top-0 ${BAND_CLASSES[eraIndex % 2]![columnIndex % 2]!}`}
          style={{
            left: percent(column.x),
            width: percent(column.width),
            height,
          }}
        />
      )),
    )}
    {eras.map(era => (
      <span
        key={era.name}
        className='absolute top-0.5 overflow-hidden text-center text-xs font-medium whitespace-nowrap text-ink'
        style={{ left: percent(era.x), width: percent(era.width) }}
      >
        {fitLabel(era)}
      </span>
    ))}
    {eras
      .filter(({ columns }) => columns.length > 1)
      .flatMap(({ columns }) => columns)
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

/** The name when it fits the column, else the abbreviation, else nothing */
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
  const fits = (label: string) =>
    label.length * CHARACTER_WIDTH_ESTIMATE + 4 <= room
  if (fits(name)) {
    return name
  }
  return fits(abbreviation) ? abbreviation : ``
}

/**
 * Labels the end of each era with its age, from the present back, skipping
 * any label without room. Recent boundaries are nearest the closest Guesses
 */
const TickLabels = ({ eras, top }: { eras: Era[]; top: number }) => {
  const ticks: { age: number; x: number }[] = []
  for (const era of eras.toReversed()) {
    const x = era.x + era.width
    if (ticks.length === 0 || ticks.at(-1)!.x - x >= MIN_TICK_GAP) {
      ticks.push({ age: era.to, x })
    }
  }
  return (
    <>
      {ticks.map(({ age, x }) => (
        <span
          key={age}
          className='absolute -translate-x-1/2 font-mono text-xs text-muted'
          style={{ left: percent(x), top }}
        >
          {age === 0 ? `now` : formatMya(age)}
        </span>
      ))}
    </>
  )
}

const LeafLabel = ({
  node,
  view,
  isToday,
  top,
}: {
  node: Exclude<ChronogramNode, { kind: `split` }>
  view: PuzzleView
  isToday: boolean
  top: number
}) => {
  const position = {
    top: top + 3,
    left: `calc(${PLOT_SHARE * 100}% + 8px)`,
    right: 0,
    height: ROW_HEIGHT - 6,
  }
  const answerLabel = isToday ? `today’s clade` : `the answer`
  if (node.kind === `answer`) {
    return view.status === `solved` ? (
      <div
        className='absolute flex flex-col justify-center overflow-hidden rounded-lg bg-ink px-2 text-white'
        style={position}
      >
        <span className='truncate text-sm leading-tight font-medium'>
          {view.answer.name}
        </span>
        <span className='font-mono text-xs leading-tight'>{answerLabel}</span>
      </div>
    ) : (
      <div
        className='absolute flex items-center gap-1.5 rounded-lg border-2 border-dashed border-accent bg-accent-soft px-2 text-accent'
        style={position}
      >
        <span className='font-bold'>?</span>
        <span className='truncate text-xs font-medium'>{answerLabel}</span>
      </div>
    )
  }
  const guess = view.misses[node.miss]!
  return (
    <div
      className={`absolute flex flex-col justify-center overflow-hidden rounded-lg px-2 ${CLOSENESS_CLASSES[closenessOf(guess.splitAge)]}`}
      style={position}
    >
      <span className='truncate text-sm leading-tight font-medium'>
        {guess.name}
      </span>
      <span className='font-mono text-xs leading-tight'>
        {formatMya(guess.splitAge)} mya
      </span>
    </div>
  )
}
