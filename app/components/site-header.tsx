import type { ReactNode } from 'react'
import { Button, DialogTrigger, Link } from 'react-aria-components'
import { href, useLocation, useRouteLoaderData } from 'react-router'
import { CalendarIcon, HelpIcon, SettingsIcon, StatsIcon } from './icons.tsx'
import { SettingsPanel } from './settings-panel.tsx'
import { Sheet } from './sheet.tsx'
import { localPuzzleNumber } from '~/puzzles.ts'
import type { clientLoader } from '~/routes/home.tsx'
import { computeStats, loadSavedPuzzles } from '~/saved-puzzles.ts'

const NAV_ITEM_CLASSES = `flex h-12 w-12.5 flex-col items-center justify-center gap-0.5 rounded-xl text-ink no-underline outline-none data-focus-visible:ring-2 data-focus-visible:ring-accent data-hovered:bg-era aria-expanded:bg-era aria-[current=page]:bg-era`

const NavLabel = ({ children }: { children: string }) => (
  <span className='text-2xs font-medium'>{children}</span>
)

/**
 * The site's name and its menu, on every page. Stats and Settings read the
 * browser's data as they open
 */
export const SiteHeader = () => {
  const { pathname } = useLocation()
  const home = useRouteLoaderData<typeof clientLoader>(`routes/home`)
  const openPuzzle = home?.savedPuzzles[home.puzzle]
  return (
    <header className='flex items-center justify-between'>
      <Link
        href={href(`/`)}
        className='py-2.5 text-2xl font-bold tracking-tight text-ink no-underline outline-none data-focus-visible:ring-2 data-focus-visible:ring-accent'
      >
        phylogenle
      </Link>
      <nav aria-label='Main' className='flex gap-0.5'>
        <Link
          href={href(`/archive`)}
          aria-current={pathname === href(`/archive`) ? `page` : undefined}
          className={NAV_ITEM_CLASSES}
        >
          <CalendarIcon />
          <NavLabel>Past</NavLabel>
        </Link>
        <SheetItem icon={<StatsIcon />} label='Stats' title='Your stats'>
          <StatsSummary />
        </SheetItem>
        <SheetItem icon={<HelpIcon />} label='Help' title='How to play'>
          <HowToPlay />
        </SheetItem>
        <SheetItem icon={<SettingsIcon />} label='Settings' title='Settings'>
          <SettingsPanel
            lockedHardMode={
              openPuzzle && openPuzzle.guesses.length > 0
                ? openPuzzle.mode === `hard`
                : null
            }
          />
        </SheetItem>
      </nav>
    </header>
  )
}

const SheetItem = ({
  icon,
  label,
  title,
  children,
}: {
  icon: ReactNode
  label: string
  title: string
  children: ReactNode
}) => (
  <DialogTrigger>
    <Button className={NAV_ITEM_CLASSES}>
      {icon}
      <NavLabel>{label}</NavLabel>
    </Button>
    <Sheet title={title}>{children}</Sheet>
  </DialogTrigger>
)

const StatsSummary = () => {
  const stats = computeStats(loadSavedPuzzles(), localPuzzleNumber(new Date()))
  const figures = [
    { label: `Solved`, value: String(stats.solved) },
    { label: `Current streak`, value: String(stats.currentStreak) },
    { label: `Best streak`, value: String(stats.longestStreak) },
    {
      label: `Average guesses`,
      value:
        stats.averageGuesses === null ? `–` : stats.averageGuesses.toFixed(1),
    },
  ]
  const mostSolves = Math.max(
    ...stats.guessCountRanges.map(({ count }) => count),
  )
  return (
    <>
      <dl className='grid grid-cols-2 gap-2'>
        {figures.map(({ label, value }) => (
          <div
            key={label}
            className='flex flex-col-reverse gap-0.5 rounded-xl bg-paper px-3 py-2.5'
          >
            <dt className='text-sm text-muted'>{label}</dt>
            <dd className='font-mono text-2xl font-medium'>{value}</dd>
          </div>
        ))}
      </dl>
      <h3 className='font-bold'>Guesses per solve</h3>
      <dl className='flex flex-col gap-1.5'>
        {stats.guessCountRanges.map(({ label, count }) => (
          <div key={label} className='flex items-center gap-2'>
            <dt className='w-11 font-mono text-xs text-muted'>{label}</dt>
            <dd className='flex flex-1'>
              <span
                style={{
                  width: `${mostSolves === 0 ? 0 : (count / mostSolves) * 100}%`,
                }}
                className={`flex h-6 min-w-7 items-center justify-end rounded-md px-2 font-mono text-xs font-medium ${
                  count > 0 && count === mostSolves
                    ? `bg-closeness-4 text-white`
                    : `bg-closeness-0 text-muted`
                }`}
              >
                {count}
              </span>
            </dd>
          </div>
        ))}
      </dl>
      <p className='text-sm text-muted'>
        Only puzzles solved on their own day count. Your stats are saved on this
        device.
      </p>
    </>
  )
}

const CLOSENESS_LEGEND = [
  { label: `1,000+`, className: `bg-closeness-0` },
  { label: `400`, className: `bg-closeness-1` },
  { label: `200`, className: `bg-closeness-2` },
  { label: `100`, className: `bg-closeness-3` },
  { label: `<100 Mya`, className: `bg-closeness-4` },
]

const HowToPlay = () => (
  <div className='flex flex-col gap-3.5'>
    <p>
      Each day there’s a mystery{` `}
      <a href='https://en.wikipedia.org/wiki/Clade'>clade</a>, like owls, roses,
      or mushrooms. A clade is an ancestor and all its descendants. Name other
      clades to close in on it.
    </p>
    <div className='flex items-center gap-2.5 rounded-2xl bg-paper p-3'>
      <AncestorDiagram />
      <p className='text-sm'>
        Each dot is a{` `}
        <strong>
          <a href='https://en.wikipedia.org/wiki/Most_recent_common_ancestor'>
            most recent common ancestor
          </a>
        </strong>
        : where a guess’s branch meets the mystery clade’s. Further right means
        more recent.
      </p>
    </div>
    <div className='flex flex-col gap-1.5'>
      <h3 className='font-bold'>Colors</h3>
      <div className='flex gap-1'>
        {CLOSENESS_LEGEND.map(({ label, className }) => (
          <span
            key={label}
            className={`h-5.5 flex-1 rounded-md ${className}`}
          />
        ))}
      </div>
      <div className='flex justify-between font-mono text-2xs text-muted'>
        {CLOSENESS_LEGEND.map(({ label }) => (
          <span key={label}>{label}</span>
        ))}
      </div>
    </div>
    <div className='flex flex-col gap-1'>
      <h3 className='font-bold'>Zoomed or to scale</h3>
      <p className='text-sm text-muted'>
        The columns are eras and periods of the{` `}
        <a href='https://en.wikipedia.org/wiki/Geologic_time_scale'>
          geologic time scale
        </a>
        . Zoomed widens the stretches of time where your guesses’ ancestors
        lived, so ancestors that lived close together stay apart. To scale draws
        every million years the same width.
      </p>
    </div>
    <div className='flex flex-col gap-1'>
      <h3 className='font-bold'>What you can guess</h3>
      <p className='text-sm text-muted'>
        Common names, like <strong>sharks</strong>, or scientific ones, like
        {` `}
        <strong>Selachimorpha</strong>. Only a closer relative than your best so
        far counts, unless you turn on Hard mode in Settings. Guesses are
        unlimited, and a new puzzle starts at midnight in your time zone.
      </p>
    </div>
    <Link href={href(`/about`)} className='text-sm font-semibold'>
      Where the data comes from
    </Link>
  </div>
)

/** Two guesses' branches meeting the mystery clade's at their ancestors */
const AncestorDiagram = () => (
  <svg
    aria-hidden
    width='110'
    height='74'
    viewBox='0 0 110 74'
    fill='none'
    className='shrink-0'
  >
    <path
      d='M4 22H30V12H64M30 22V40H48M48 40V30H64M48 40V58H64'
      className='stroke-accent'
      strokeWidth='2.5'
    />
    <path d='M30 12H64M48 30H64' className='stroke-muted' strokeWidth='2' />
    <circle cx='30' cy='22' r='3.5' className='fill-ink' />
    <circle cx='48' cy='40' r='3.5' className='fill-ink' />
    <rect
      x='66'
      y='5'
      width='40'
      height='14'
      rx='4'
      className='fill-closeness-1'
    />
    <rect
      x='66'
      y='23'
      width='40'
      height='14'
      rx='4'
      className='fill-closeness-3'
    />
    <rect
      x='66'
      y='51'
      width='40'
      height='14'
      rx='4'
      strokeDasharray='3 2'
      className='fill-accent-soft stroke-accent'
    />
  </svg>
)
