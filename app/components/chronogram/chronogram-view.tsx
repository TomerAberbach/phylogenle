import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { CLOSENESS_CLASSES } from '../ui/closeness-classes.ts'
import { layOutHeader, layOutTicks } from './axis-labels.ts'
import { layOutChronogram } from '~/components/chronogram/geological-zoom.ts'
import type {
  Era,
  PlacedNode,
} from '~/components/chronogram/geological-zoom.ts'
import { useKeyboardInset } from '~/components/chronogram/use-keyboard-inset.ts'
import { useSize } from '~/components/chronogram/use-size.ts'
import type { ChronogramNode } from '~/game/chronogram.ts'
import type { PuzzleView } from '~/game/game.ts'
import { closenessOf } from '~/puzzle/closeness.ts'
import { formatMya } from '~/puzzle/format.ts'
import type { TimeScale } from '~/puzzle/time-scale.ts'

/**
 * The Chronogram drawn over geological time. Era names stay put above the
 * branches. The rows share the visible height until the tips no longer fit,
 * such as when a phone's keyboard covers part of the tree, and then the
 * branches scroll, starting at the most recent. Without room for them, the
 * vertical column names give way too
 */
export const ChronogramView = ({
  view,
  scale,
}: {
  view: PuzzleView
  scale: TimeScale
}) => {
  const { chronogram } = view
  const { eras, nodes, rows } = useMemo(
    () => layOutChronogram(chronogram, scale),
    [chronogram, scale],
  )
  const rootRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const keyboardInset = useKeyboardInset()
  // The whole view's height sets the header, so hiding the column names, which
  // gives the branches more room, can't bring them back
  const showsColumnNames =
    useSize(rootRef, ESTIMATED_SIZE).height - keyboardInset >=
    MIN_HEIGHT_WITH_COLUMN_NAMES
  const { width, height: frameHeight } = useSize(frameRef, ESTIMATED_SIZE)
  const height = frameHeight - keyboardInset
  const scrolls = rows * FILL_ROW_HEIGHT > height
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
  const latestMiss = view.status === `playing` ? view.misses.length - 1 : -1
  const rowY = (y: number) =>
    scrolls
      ? `${SCROLL_PADDING + y * SCROLL_ROW_HEIGHT}px`
      : `${(y / rows) * 100}%`

  return (
    <div ref={rootRef} className='flex min-h-0 flex-1 flex-col'>
      <EraHeader
        eras={eras}
        plotWidth={plotWidth}
        showsColumnNames={showsColumnNames}
      />
      <div ref={frameRef} className='relative min-h-0 flex-1'>
        {/* Behind the rows, so it spans the frame however few rows there are */}
        <ColumnShading eras={eras} className='inset-y-0' />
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
              nodes={nodes}
              rows={rows}
              padding={scrolls ? SCROLL_PADDING : 0}
            />
            {nodes.map((node, index) =>
              node.kind === `split` ? (
                <SplitDot
                  key={index}
                  left={toPlotPercent(node.x)}
                  top={rowY(node.y)}
                />
              ) : (
                <Tip
                  key={index}
                  node={node}
                  view={view}
                  isLatest={node.kind === `miss` && node.miss === latestMiss}
                  isCompact={scrolls}
                  top={rowY(node.y)}
                />
              ),
            )}
          </div>
        </div>
        {scrolls && hasCladesAbove ? <MoreCladesHint /> : null}
      </div>
      <TickLabels eras={eras} plotWidth={plotWidth} />
      <p className='text-2xs text-muted'>Million years ago (Mya)</p>
    </div>
  )
}

/** The era brackets and the vertical column names above the branches */
const EraHeader = ({
  eras,
  plotWidth,
  showsColumnNames,
}: {
  eras: Era[]
  plotWidth: number
  showsColumnNames: boolean
}) => {
  const header = layOutHeader(eras, plotWidth, showsColumnNames)
  return (
    <div
      aria-hidden
      className='relative shrink-0'
      style={{ height: header.height }}
    >
      <ColumnShading
        eras={eras}
        className='bottom-0'
        style={{ top: header.columnTop }}
      />
      {header.brackets.map(({ x, width: bracketWidth, label }) => (
        <div
          key={x}
          className='absolute top-1 flex h-3 justify-center rounded-t-sm border border-b-0 border-muted'
          style={{
            left: `calc(${toPlotPercent(x)} + 1px)`,
            width: `calc(${toPlotPercent(bracketWidth)} - 2px)`,
          }}
        >
          {label ? (
            <span className='-mt-2 bg-white px-1 text-3xs font-bold whitespace-nowrap text-ink'>
              {label}
            </span>
          ) : null}
        </div>
      ))}
      {header.columnNames.map(({ x, y, name }) => (
        <span
          key={name}
          className='absolute text-3xs font-medium tracking-wide whitespace-nowrap text-ink'
          style={{
            left: `calc(${toPlotPercent(x)} - 6px)`,
            top: y,
            writingMode: `vertical-rl`,
          }}
        >
          {name}
        </span>
      ))}
    </div>
  )
}

const ColumnShading = ({
  eras,
  className,
  style,
}: {
  eras: Era[]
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
          left: toPlotPercent(column.x),
          width: toPlotPercent(column.width),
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
  nodes,
  rows,
  padding,
}: {
  nodes: PlacedNode[]
  rows: number
  padding: number
}) => {
  const lineage = answerLineage(nodes)
  const root = nodes[0]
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
        width: toPlotPercent(1),
        height: `calc(100% - ${padding * 2}px)`,
      }}
      viewBox={`0 0 1000 ${rows}`}
      preserveAspectRatio='none'
    >
      {nodes.map((to, node) => {
        if (to.parent === -1) {
          return null
        }
        const from = nodes[to.parent]!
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
      {root?.kind === `split` ? (
        <path
          d={`M 0 ${root.y} H ${root.x * 1000}`}
          vectorEffect='non-scaling-stroke'
          {...strokeOf(0)}
        />
      ) : null}
    </svg>
  )
}

/** The nodes from the Answer's tip up to the root */
const answerLineage = (nodes: ChronogramNode[]): Set<number> => {
  const lineage = new Set<number>()
  for (
    let node = nodes.findIndex(({ kind }) => kind === `answer`);
    node !== -1;
    node = nodes[node]!.parent
  ) {
    lineage.add(node)
  }
  return lineage
}

/** A Split, drawn where its branches fork */
const SplitDot = ({ left, top }: { left: string; top: string }) => (
  <span
    aria-hidden
    className='absolute size-1.75 -translate-1/2 rounded-full bg-ink'
    style={{ left, top }}
  />
)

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
  const box = `@container absolute right-0 flex rounded-lg px-2`
  if (node.kind === `answer`) {
    return view.status === `solved` ? (
      <div
        className={`${box} flex-col justify-center bg-ink text-white`}
        style={style}
      >
        <span
          className='truncate leading-tight font-semibold'
          style={fitToCard(view.answer.name)}
        >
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
        isLatest ? `ring-2 ring-ink ring-inset` : ``
      }`}
      style={style}
    >
      <span
        className='truncate leading-tight font-semibold'
        style={fitToCard(miss.name)}
      >
        {miss.name}
      </span>
      <span className='shrink-0 font-mono text-2xs'>
        {formatMya(miss.splitAge)}
        {isCompact ? `` : ` Mya`}
      </span>
    </div>
  )
}

/**
 * Shrinks a long name's text to fit the card's width, down to the smallest
 * size, past which the name is cut off. The size comes from the name's length,
 * so the server renders it without measuring
 */
const fitToCard = (name: string): CSSProperties => ({
  fontSize: `clamp(var(--text-xs), calc(100cqi / ${CHARACTER_WIDTH_EM * name.length}), var(--text-sm))`,
})

/**
 * A character's width in Space Grotesk semibold, in ems. English names average
 * 0.53 to 0.55, and the margin keeps a name from being cut off
 */
const CHARACTER_WIDTH_EM = 0.57

/** Shades the top edge while clades are scrolled above the view */
const MoreCladesHint = () => (
  <div
    aria-hidden
    className='pointer-events-none absolute inset-x-0 top-0 h-2.5 bg-linear-to-b from-ink/15'
  />
)

/** Labels era boundaries with their age */
const TickLabels = ({
  eras,
  plotWidth,
}: {
  eras: Era[]
  plotWidth: number
}) => (
  <div aria-hidden className='relative h-4 shrink-0'>
    {layOutTicks(eras, plotWidth).map(({ age, x }) => (
      <span
        key={age}
        className='absolute top-0.5 -translate-x-1/2 font-mono text-3xs text-muted'
        style={{ left: toPlotPercent(x) }}
      >
        {age === 0 ? `now` : formatMya(age)}
      </span>
    ))}
  </div>
)

/**
 * Spelled out so Tailwind finds the class names. Eras and the columns within
 * each era alternate between them
 */
const COLUMN_FILLS = [`bg-era`, `bg-era-alt`] as const

/**
 * A share of the plot's width as a CSS percentage of the view's, so the server
 * renders the tree at its final width without measuring it
 */
const toPlotPercent = (share: number): string => `${share * PLOT_SHARE * 100}%`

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
/**
 * The tree's size on a phone, before the browser measures it, which decides
 * which labels have room. The rows share its height, as they do until they no
 * longer fit
 */
const ESTIMATED_SIZE = { width: 340, height: Infinity }
/**
 * The shortest view that keeps the vertical column names, which take about
 * 90px, and still has room for a few rows
 */
const MIN_HEIGHT_WITH_COLUMN_NAMES = 260
