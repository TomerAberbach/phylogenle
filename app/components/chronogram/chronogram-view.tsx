import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, RefObject } from 'react'
import {
  Button,
  Dialog,
  DialogTrigger,
  Link,
  Popover,
} from 'react-aria-components'
import { CLOSENESS_CLASSES } from '../ui/closeness-classes.ts'
import { ExternalLinkIcon } from '../ui/icons.tsx'
import { POPOVER_CLASSES } from '../ui/popover-classes.ts'
import { writeWikipediaUrl } from '../ui/wikipedia.ts'
import { layOutHeader, layOutTicks } from './axis-labels.ts'
import { layOutChronogram } from './layout.ts'
import type { Era, PlacedNode } from './layout.ts'
import { useKeyboardInset } from '~/components/chronogram/use-keyboard-inset.ts'
import type { ChronogramNode } from '~/game/chronogram.ts'
import type { PuzzleView } from '~/game/game.ts'
import { closenessOf } from '~/puzzle/closeness.ts'
import { formatMya } from '~/puzzle/format.ts'
import type { TimeScale } from '~/puzzle/time-scale.ts'

/**
 * The Chronogram drawn over geological time. Era names stay put above the
 * branches. The rows share the visible height until they'd be too short, such
 * as when a phone's keyboard covers part of the tree, and then the branches
 * scroll, starting at the most recent. The view is at least 260px tall, so
 * the vertical column names keep their room, and the page scrolls past that.
 * CSS sizes all of it, so the server renders the tree at its final size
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
  const scrollerRef = useRef<HTMLDivElement>(null)
  const keyboardInset = useKeyboardInset()
  const hasCladesAbove = useHasCladesAbove(
    scrollerRef,
    `${rows} ${keyboardInset}`,
  )
  const latestMiss = view.status === `playing` ? view.misses.length - 1 : -1

  return (
    <div
      data-keyboard={keyboardInset > 0 || undefined}
      className='group flex min-h-65 flex-1 flex-col'
    >
      <EraHeader eras={eras} />
      <div
        className='relative min-h-0 flex-1 chronogram-timeline-scope'
        style={{ '--clades-above': hasCladesAbove ? 1 : 0 } as CSSProperties}
      >
        {/* Behind the rows, so it spans the frame however few rows there are */}
        <ColumnShading eras={eras} className='inset-y-0' />
        {/* Reversed, so it starts scrolled to the most recent splits */}
        <div
          ref={scrollerRef}
          className='absolute inset-0 flex flex-col-reverse overflow-y-auto chronogram-scroller'
        >
          <div
            className='relative shrink-0'
            style={
              {
                '--rows': rows,
                '--row': `max(${MIN_ROW_HEIGHT}px, (100cqh - ${keyboardInset}px) / var(--rows))`,
                height: `calc(var(--row) * var(--rows))`,
              } as CSSProperties
            }
          >
            <Branches nodes={nodes} rows={rows} />
            {nodes.map((node, index) =>
              node.kind === `split` ? (
                <SplitDot
                  key={index}
                  left={toPlotPercent(node.x)}
                  top={toRowTop(node.y)}
                />
              ) : (
                <Tip
                  key={index}
                  node={node}
                  view={view}
                  isLatest={node.kind === `miss` && node.miss === latestMiss}
                  top={toRowTop(node.y)}
                />
              ),
            )}
          </div>
        </div>
        <MoreCladesHint />
      </div>
      <TickLabels eras={eras} />
      <p className='text-2xs text-muted'>Million years ago (Mya)</p>
    </div>
  )
}

/**
 * Whether clades are scrolled above the view. It returns to the most recent
 * splits whenever `resetKey` changes, such as after each Guess
 */
const useHasCladesAbove = (
  scrollerRef: RefObject<HTMLDivElement | null>,
  resetKey: string,
): boolean => {
  const [hasCladesAbove, setHasCladesAbove] = useState(false)
  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) {
      return
    }
    // Reversed, so the most recent splits are at 0 and earlier ones above it
    const update = () => {
      setHasCladesAbove(
        scroller.scrollHeight - scroller.clientHeight + scroller.scrollTop > 1,
      )
    }
    scroller.scrollTop = 0
    update()
    const observer = new ResizeObserver(update)
    observer.observe(scroller)
    scroller.addEventListener(`scroll`, update)
    return () => {
      observer.disconnect()
      scroller.removeEventListener(`scroll`, update)
    }
  }, [scrollerRef, resetKey])
  return hasCladesAbove
}

/** A row's position, in the rows' height that CSS sets */
const toRowTop = (y: number): string => `calc(var(--row) * ${y})`

/**
 * The era brackets and the vertical column names above the branches. CSS
 * shows each label while it has room. The names give way when the keyboard
 * covers the page on iOS, which doesn't shrink it
 */
const EraHeader = ({ eras }: { eras: Era[] }) => {
  const header = layOutHeader(eras)
  // As tall as the tallest column name showing
  const namesHeight = `max(0px, ${header.columnNames
    .map(({ height, from, until }) => whilePlotFits(`${height}px`, from, until))
    .join(`, `)})`
  return (
    <div
      aria-hidden
      className='relative h-(--with-names) shrink-0 group-data-keyboard:h-(--without-names)'
      style={
        {
          '--without-names': `${header.heightWithoutNames}px`,
          '--with-names': `calc(${header.heightWithoutNames}px + ${namesHeight})`,
        } as CSSProperties
      }
    >
      <ColumnShading
        eras={eras}
        className='bottom-0'
        style={{ top: header.columnTop }}
      />
      {header.brackets.map(({ x, width, label, labelFrom, bracketFrom }) => {
        const border = whilePlotFits(`1px`, bracketFrom)
        return (
          <div
            key={x}
            className='absolute top-1 flex h-3 justify-center rounded-t-sm border border-b-0 border-muted'
            style={{
              left: `calc(${toPlotPercent(x)} + 1px)`,
              width: `calc(${toPlotPercent(width)} - 2px)`,
              borderTopWidth: border,
              borderLeftWidth: border,
              borderRightWidth: border,
            }}
          >
            <span
              className='-mt-2 bg-white font-bold whitespace-nowrap text-ink'
              style={{
                fontSize: whilePlotFits(`var(--text-3xs)`, labelFrom),
                paddingInline: whilePlotFits(`0.25rem`, labelFrom),
              }}
            >
              {label}
            </span>
          </div>
        )
      })}
      {header.columnNames.map(({ x, name, from, until }) => (
        <span
          key={name}
          className='absolute font-medium tracking-wide whitespace-nowrap text-ink group-data-keyboard:hidden'
          style={{
            left: `calc(${toPlotPercent(x)} - 6px)`,
            top: header.nameTop,
            writingMode: `vertical-rl`,
            fontSize: whilePlotFits(`var(--text-3xs)`, from, until),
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
const Branches = ({ nodes, rows }: { nodes: PlacedNode[]; rows: number }) => {
  const lineage = answerLineage(nodes)
  const root = nodes[0]
  const strokeOf = (node: number) =>
    lineage.has(node)
      ? { className: `stroke-accent`, strokeWidth: 3 }
      : { className: `stroke-muted`, strokeWidth: 2 }
  return (
    <svg
      aria-hidden
      className='absolute top-0 left-0 h-full'
      style={{ width: toPlotPercent(1) }}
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

/**
 * A Miss's or the Answer's card, at the end of its branch. It takes two lines
 * when its row has room, and one when the rows are short
 */
const Tip = ({
  node,
  view,
  isLatest,
  top,
}: {
  node: Exclude<ChronogramNode, { kind: `split` }>
  view: PuzzleView
  isLatest: boolean
  top: string
}) => {
  const style = {
    top,
    left: `${TIP_SHARE * 100}%`,
    height: `min(${MAX_TIP_HEIGHT_REM}rem, var(--row) - ${TIP_GAP}px)`,
  }
  const box = `chronogram-tip absolute right-0 -translate-y-1/2 rounded-lg`
  if (node.kind === `answer`) {
    return view.status === `solved` ? (
      <div className={`${box} bg-ink px-2 text-white`} style={style}>
        <div className='flex size-full flex-col justify-center gap-0.5 short-tip:flex-row short-tip:items-center short-tip:justify-between short-tip:gap-1'>
          <span
            className='min-w-0 scroll-name-x text-(length:--one-line) leading-none font-semibold'
            style={fitToCard(view.answer.name)}
          >
            {view.answer.name}
          </span>
          <span className='text-2xs leading-none text-line short-tip:hidden'>
            The answer
          </span>
        </div>
      </div>
    ) : (
      <div
        className={`${box} border-2 border-dashed border-accent bg-accent-soft px-2 text-accent`}
        style={style}
      >
        <div className='flex size-full items-center gap-1.5'>
          <span className='font-bold'>?</span>
          <span className='truncate text-sm font-semibold'>Mystery clade</span>
        </div>
      </div>
    )
  }
  const miss = view.misses[node.miss]!
  const closeness = CLOSENESS_CLASSES[closenessOf(miss.splitAge)]
  const answerName =
    view.status === `solved` ? `the answer` : `the mystery clade`
  // A Miss that holds the Answer, or is inside it, never split from it
  const isNested = miss.isInsideAnswer || miss.holdsAnswer
  const relation = isNested
    ? `${miss.holdsAnswer ? `Includes` : `Part of`} ${answerName}, with a common ancestor`
    : `Split from ${answerName}`
  // An Uncounted guess is outlined, with its Closeness as a bar on the left.
  // Its outline darkens when it's the latest, where a counted card gets a ring
  const fill = miss.counts
    ? `px-2 ${closeness} ${isLatest ? `ring-2 ring-ink ring-inset` : ``}`
    : `border-2 border-dashed bg-white pr-2 pl-3 text-ink ${
        isLatest ? `border-ink` : `border-muted`
      }`
  return (
    <DialogTrigger>
      <Button
        className={`${box} ${fill} flex items-center text-left focus-ring`}
        style={style}
        aria-label={`${miss.name}, ${isNested ? `common ancestor` : `split`} ${formatMya(miss.splitAge)} million years ago${miss.counts ? `` : `, not closer`}`}
      >
        {miss.counts ? null : (
          <span
            aria-hidden
            className={`absolute inset-y-1 left-1 w-1 rounded-full ${closeness}`}
          />
        )}
        <span
          className={`min-w-0 leading-tight font-semibold ${
            miss.name.length <= LONGEST_WRAPPED_NAME
              ? `line-clamp-2 text-(length:--two-lines) short-tip:block short-tip:scroll-name-x short-tip:text-(length:--one-line)`
              : `block scroll-name-x text-(length:--one-line)`
          }`}
          style={fitToCard(miss.name)}
        >
          {miss.name}
        </span>
      </Button>
      <Popover placement='top end' className={`max-w-64 ${POPOVER_CLASSES}`}>
        <Dialog
          aria-label={miss.name}
          className='flex flex-col gap-1 outline-none'
        >
          <span className='font-semibold'>{miss.name}</span>
          <span>
            {relation}
            {` `}
            <span className='font-mono font-medium'>
              {formatMya(miss.splitAge)}
            </span>
            {` `}Mya
          </span>
          {miss.counts ? null : (
            <span className='text-muted'>
              Not closer than an earlier guess, so it was free
            </span>
          )}
          {miss.article && (
            <Link
              href={writeWikipediaUrl(miss.article)}
              target='_blank'
              className='inline-flex items-center gap-1 self-start font-semibold text-accent underline underline-offset-2 focus-ring'
            >
              Wikipedia
              <ExternalLinkIcon />
            </Link>
          )}
        </Dialog>
      </Popover>
    </DialogTrigger>
  )
}

/**
 * Text sizes that fit a long name to the card's width, as `--one-line` and,
 * for a card with room to wrap, `--two-lines`, down to the smallest size, past
 * which a name on one line scrolls. The sizes come from the name's length, so the
 * server renders them without measuring
 */
const fitToCard = (name: string): CSSProperties =>
  ({
    '--one-line': fitToLines(name, 1),
    '--two-lines': fitToLines(name, 2),
  }) as CSSProperties

/**
 * The most characters of a name that wraps to two lines when its row has
 * room. A longer one stays on one line and scrolls, since two lines of the
 * smallest text on a phone hold about this many, less what the line breaks
 * between words waste
 */
const LONGEST_WRAPPED_NAME = 24

/** The text size that fits a name to the card's width in `lines` lines */
const fitToLines = (name: string, lines: number): string =>
  `clamp(var(--text-xs), calc(${100 * lines}cqi / ${CHARACTER_WIDTH_EM * name.length}), var(--text-sm))`

/**
 * A character's width in Space Grotesk semibold, in ems. Names with wide
 * letters, such as "Common octopus", reach 0.61, and the margin keeps a name
 * from overflowing its lines
 */
const CHARACTER_WIDTH_EM = 0.64

/**
 * Shades the top edge while clades are scrolled above the view, through the
 * scroller's scroll timeline in `app.css`
 */
const MoreCladesHint = () => (
  <div
    aria-hidden
    className='pointer-events-none absolute inset-x-0 top-0 h-2.5 clades-above-shadow bg-linear-to-b from-ink/15'
  />
)

/** Labels column boundaries with their age, each while it has room */
const TickLabels = ({ eras }: { eras: Era[] }) => (
  <div aria-hidden className='relative h-4 shrink-0'>
    {layOutTicks(eras).map(({ age, x, from }) => (
      <span
        key={age}
        className='absolute top-0.5 -translate-x-1/2 font-mono text-muted'
        style={{
          left: toPlotPercent(x),
          fontSize: whilePlotFits(`var(--text-3xs)`, from),
        }}
      >
        {age === 0 ? `now` : formatMya(age)}
      </span>
    ))}
  </div>
)

/**
 * A CSS length that is `full` while the plot is at least `from` pixels wide
 * and narrower than `until`, and 0 otherwise. The plot is a share of the
 * view's width, which is a size container, so it needs no measuring
 */
const whilePlotFits = (full: string, from: number, until = Infinity) => {
  if (!Number.isFinite(from)) {
    return `0px`
  }
  // Not cqi, which measures the height for vertical text
  const plot = `${PLOT_SHARE * 100}cqw`
  const widerThanFrom = `(${plot} - ${from}px) * 1000`
  const limit = Number.isFinite(until)
    ? `min(${widerThanFrom}, (${until}px - ${plot}) * 1000)`
    : widerThanFrom
  return `clamp(0px, ${limit}, ${full})`
}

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
/** The shortest row, below which the branches scroll */
const MIN_ROW_HEIGHT = 30
/**
 * The tallest tip card, in rems, so it grows with the phone's text size. Tall
 * rows leave room around it
 */
const MAX_TIP_HEIGHT_REM = 2.5
/** The least room between two tip cards */
const TIP_GAP = 4
