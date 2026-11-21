import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CLOSENESS_CLASSES } from '../ui/closeness-classes.ts'
import { layOutChronogram } from '~/components/chronogram/geological-zoom.ts'
import type { Era, TimeScale } from '~/components/chronogram/geological-zoom.ts'
import { useSize } from '~/components/chronogram/use-size.ts'
import type { Chronogram, ChronogramNode } from '~/game/chronogram.ts'
import type { PuzzleView } from '~/game/game.ts'
import { closenessOf } from '~/puzzle/closeness.ts'
import { formatMya } from '~/puzzle/format.ts'

/** The branches take this share of the width */
const PLOT_SHARE = 0.58
/** The tips start at this share of the width, after a gap from the branches */
const TIP_SHARE = 0.6
/** The tallest row and tip when the rows share the tree's height */
const FILL_ROW_HEIGHT = 42
const FILL_TIP_HEIGHT = 40
/** The row and tip heights once the branches scroll */
const SCROLL_ROW_HEIGHT = 30
const SCROLL_TIP_HEIGHT = 26
const SCROLL_PADDING = 6
/** Where the columns' shading starts, below the era brackets */
const COLUMN_TOP = 20
/** Estimates of the width of a 10px label's characters */
const CHARACTER_WIDTH = 5.8
/** The narrowest column that gets a vertical name */
const MIN_NAMED_COLUMN_WIDTH = 12
/** The narrowest gap between two tick labels */
const MIN_TICK_GAP = 28
/**
 * The tree's size on a phone, before the browser measures it. The rows share
 * its height, as they do until they no longer fit
 */
const ESTIMATED_SIZE = { width: 340, height: Infinity }
/** Era boundaries that get a tick, from the present back */
const TICK_AGES = new Set([0, 66, 251.9, 539])

/**
 * The Chronogram drawn over geological time. Era names stay put above the
 * branches. The rows share the tree's height until the tips no longer fit, or
 * while the player types, and then the branches scroll, starting at the most
 * recent
 */
export const ChronogramView = ({
  view,
  scale,
  isTyping,
}: {
  view: PuzzleView
  scale: TimeScale
  /** Whether the guess box has focus, which leaves less room on a phone */
  isTyping: boolean
}) => {
  const { chronogram } = view
  const { eras, positions, rows } = useMemo(
    () => layOutChronogram(chronogram, scale),
    [chronogram, scale],
  )
  const frameRef = useRef<HTMLDivElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const { width, height } = useSize(frameRef, ESTIMATED_SIZE)
  const scrolls = isTyping || rows * FILL_ROW_HEIGHT > height
  // Bottom-anchored, so any scroll offset leaves clades above the view
  const [hasCladesAbove, setHasCladesAbove] = useState(false)

  // Starts at the most recent splits, and returns to them after each Guess
  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    if (scroller) {
      scroller.scrollTop = scroller.scrollHeight
    }
  }, [scrolls, rows, height])

  const plotWidth = width * PLOT_SHARE
  const header = layOutHeader(eras, plotWidth, isTyping)
  const latestMiss = view.status === `playing` ? view.misses.length - 1 : -1
  const rowY = (y: number) =>
    scrolls
      ? `${SCROLL_PADDING + y * SCROLL_ROW_HEIGHT}px`
      : `${(y / rows) * 100}%`

  return (
    <div className='flex min-h-0 flex-1 flex-col'>
      <div
        aria-hidden
        className='relative shrink-0'
        style={{ height: header.height }}
      >
        <ColumnShading
          eras={eras}
          plotWidth={plotWidth}
          className='bottom-0'
          style={{ top: COLUMN_TOP }}
        />
        {header.brackets.map(({ x, width: bracketWidth, label }) => (
          <div
            key={x}
            className='absolute top-1 flex h-3 justify-center rounded-t-sm border border-b-0 border-muted'
            style={{ left: x + 1, width: bracketWidth - 2 }}
          >
            {label ? (
              <span className='-mt-2 bg-white px-1 text-3xs font-bold whitespace-nowrap text-ink'>
                {label}
              </span>
            ) : null}
          </div>
        ))}
        {header.columnNames.map(({ x, name }) => (
          <span
            key={name}
            className='absolute text-3xs font-medium tracking-wide whitespace-nowrap text-ink'
            style={{ left: x, top: COLUMN_TOP + 6, writingMode: `vertical-rl` }}
          >
            {name}
          </span>
        ))}
      </div>
      <div ref={frameRef} className='relative min-h-0 flex-1'>
        {/* Behind the rows, so it spans the frame however few rows there are */}
        <ColumnShading
          eras={eras}
          plotWidth={plotWidth}
          className='inset-y-0'
        />
        <div
          ref={scrollerRef}
          onScroll={event => {
            setHasCladesAbove(event.currentTarget.scrollTop > 0)
          }}
          className={`absolute inset-0 flex flex-col ${scrolls ? `overflow-y-auto` : `overflow-hidden`}`}
        >
          {/* Anchored at the bottom, beside the guess box */}
          <div
            className='relative mt-auto shrink-0'
            style={{
              height: scrolls
                ? SCROLL_PADDING * 2 + rows * SCROLL_ROW_HEIGHT
                : `100%`,
            }}
          >
            <Branches
              chronogram={chronogram}
              positions={positions}
              rows={rows}
              plotWidth={plotWidth}
              padding={scrolls ? SCROLL_PADDING : 0}
            />
            {chronogram.map((node, index) =>
              node.kind === `split` ? (
                <span
                  key={index}
                  aria-hidden
                  className='absolute size-1.75 -translate-1/2 rounded-full bg-ink'
                  style={{
                    left: positions[index]!.x * plotWidth,
                    top: rowY(positions[index]!.y),
                  }}
                />
              ) : (
                <Tip
                  key={index}
                  node={node}
                  view={view}
                  isLatest={node.kind === `miss` && node.miss === latestMiss}
                  isCompact={scrolls}
                  top={rowY(positions[index]!.y)}
                />
              ),
            )}
          </div>
        </div>
        {scrolls && hasCladesAbove ? (
          <>
            <div
              aria-hidden
              className='pointer-events-none absolute inset-x-0 top-0 h-2.5 bg-linear-to-b from-ink/15'
            />
            <span
              aria-hidden
              className='pointer-events-none absolute top-1.5 flex justify-center'
              style={{ left: `${TIP_SHARE * 100}%`, right: 0 }}
            >
              <span className='rounded-full border border-line bg-white px-2.5 text-2xs leading-5 font-semibold text-ink shadow-sm'>
                ↑ More clades
              </span>
            </span>
          </>
        ) : null}
      </div>
      <TickLabels eras={eras} plotWidth={plotWidth} />
      <p className='text-2xs text-muted'>Million years ago (Mya)</p>
    </div>
  )
}

/**
 * The era brackets and the vertical column names. Every era whose name fits
 * gets a bracket with its name. An era split into periods always gets one, so
 * its periods read as one group, and its periods get vertical names, as does
 * an era too narrow for its name. While the player types, only the brackets
 * stay, leaving room for the branches
 */
const layOutHeader = (eras: Era[], plotWidth: number, isTyping: boolean) => {
  const brackets: { x: number; width: number; label: string }[] = []
  const columnNames: { x: number; name: string }[] = []
  for (const era of eras) {
    const width = era.width * plotWidth
    const fits = era.name.length * CHARACTER_WIDTH <= width - 4
    const isSplit = era.columns.length > 1
    if (fits || isSplit) {
      brackets.push({
        x: era.x * plotWidth,
        width,
        label: fits ? era.name : ``,
      })
    }
    if ((isSplit || !fits) && !isTyping) {
      for (const column of era.columns) {
        const columnWidth = column.width * plotWidth
        if (columnWidth >= MIN_NAMED_COLUMN_WIDTH) {
          columnNames.push({
            x: (column.x + column.width / 2) * plotWidth - 6,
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
    height:
      longestName === 0
        ? COLUMN_TOP + 4
        : COLUMN_TOP + 12 + Math.ceil(longestName * CHARACTER_WIDTH),
  }
}

/**
 * Spelled out so Tailwind finds the class names. Eras and the columns within
 * each era alternate between them
 */
const COLUMN_FILLS = [`bg-era`, `bg-era-alt`] as const

const ColumnShading = ({
  eras,
  plotWidth,
  className,
  style,
}: {
  eras: Era[]
  plotWidth: number
  className: string
  style?: React.CSSProperties
}) =>
  eras.flatMap((era, eraIndex) =>
    era.columns.map((column, columnIndex) => (
      <div
        key={column.name}
        aria-hidden
        className={`absolute ${className} ${COLUMN_FILLS[(eraIndex + columnIndex + 1) % 2]}`}
        style={{
          ...style,
          left: column.x * plotWidth,
          width: column.width * plotWidth,
        }}
      />
    )),
  )

/**
 * Draws each branch as an elbow from its parent, and each tip's branch on to
 * the tips. The Answer's lineage, from the root to the Answer's tip, is
 * thicker and in the accent color
 */
const Branches = ({
  chronogram,
  positions,
  rows,
  plotWidth,
  padding,
}: {
  chronogram: Chronogram
  positions: { x: number; y: number }[]
  rows: number
  plotWidth: number
  padding: number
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
  const strokeOf = (node: number) =>
    lineage.has(node)
      ? { className: `stroke-accent`, strokeWidth: 3 }
      : { className: `stroke-muted`, strokeWidth: 2 }
  return (
    <svg
      aria-hidden
      className='absolute left-0'
      style={{
        top: padding,
        width: plotWidth,
        height: `calc(100% - ${padding * 2}px)`,
      }}
      viewBox={`0 0 1000 ${rows}`}
      preserveAspectRatio='none'
    >
      {chronogram.map(({ parent }, node) => {
        if (parent === -1) {
          return null
        }
        const from = positions[parent]!
        const to = positions[node]!
        return (
          <path
            key={node}
            d={`M ${from.x * 1000} ${from.y} V ${to.y} H ${to.x * 1000}`}
            fill='none'
            vectorEffect='non-scaling-stroke'
            {...strokeOf(node)}
          />
        )
      })}
      {chronogram[0]?.kind === `split` ? (
        <path
          d={`M 0 ${root.y} H ${root.x * 1000}`}
          vectorEffect='non-scaling-stroke'
          {...strokeOf(0)}
        />
      ) : null}
    </svg>
  )
}

/** Labels era boundaries with their age, skipping any without room */
const TickLabels = ({
  eras,
  plotWidth,
}: {
  eras: Era[]
  plotWidth: number
}) => {
  const ticks: { age: number; x: number }[] = []
  for (const era of eras.toReversed()) {
    const x = (era.x + era.width) * plotWidth
    if (
      TICK_AGES.has(era.to) &&
      (ticks.length === 0 || ticks.at(-1)!.x - x >= MIN_TICK_GAP)
    ) {
      ticks.push({ age: era.to, x })
    }
  }
  return (
    <div aria-hidden className='relative h-4 shrink-0'>
      {ticks.map(({ age, x }) => (
        <span
          key={age}
          className='absolute top-0.5 -translate-x-1/2 font-mono text-3xs text-muted'
          style={{ left: x }}
        >
          {age === 0 ? `now` : formatMya(age)}
        </span>
      ))}
    </div>
  )
}

const Tip = ({
  node,
  view,
  isLatest,
  isCompact,
  top,
}: {
  node: Exclude<ChronogramNode, { kind: `split` }>
  view: PuzzleView
  isLatest: boolean
  /** One line instead of two, once the branches scroll */
  isCompact: boolean
  top: string
}) => {
  const height = isCompact ? SCROLL_TIP_HEIGHT : FILL_TIP_HEIGHT
  const style = {
    top,
    left: `${TIP_SHARE * 100}%`,
    height,
    marginTop: -height / 2,
  }
  const box = `absolute right-0 flex rounded-lg px-2`
  if (node.kind === `answer`) {
    return view.status === `solved` ? (
      <div
        className={`${box} flex-col justify-center bg-ink text-white`}
        style={style}
      >
        <span className='truncate text-sm leading-tight font-semibold'>
          {view.answer.name}
        </span>
        {isCompact ? null : (
          <span className='text-2xs text-line'>The answer</span>
        )}
      </div>
    ) : (
      <div
        className={`${box} items-center gap-1.5 border-2 border-dashed border-accent bg-accent-soft text-accent`}
        style={style}
      >
        <span className='font-bold'>?</span>
        <span className='truncate text-sm font-semibold'>Mystery clade</span>
      </div>
    )
  }
  const miss = view.misses[node.miss]!
  return (
    <div
      className={`${box} ${
        isCompact
          ? `items-center justify-between gap-1`
          : `flex-col justify-center`
      } ${CLOSENESS_CLASSES[closenessOf(miss.splitAge)]} ${
        isLatest ? `ring-2 ring-ink` : ``
      }`}
      style={style}
    >
      <span className='flex min-w-0 items-center justify-between gap-1 text-sm leading-tight font-semibold'>
        <span className='truncate'>{miss.name}</span>
        {isLatest && !isCompact ? (
          <span className='text-3xs font-bold tracking-wider uppercase'>
            Latest
          </span>
        ) : null}
      </span>
      <span className='shrink-0 font-mono text-2xs'>
        {formatMya(miss.splitAge)}
        {isCompact ? `` : ` Mya`}
      </span>
    </div>
  )
}
