import type { ReactNode } from 'react'
import { Button, DialogTrigger, Link } from 'react-aria-components'
import { href, useLocation, useRouteLoaderData } from 'react-router'
import {
  CalendarIcon,
  HelpIcon,
  SettingsIcon,
  StatsIcon,
} from '../ui/icons.tsx'
import { Sheet } from '../ui/sheet.tsx'
import { HowToPlay } from './how-to-play.tsx'
import { SettingsPanel } from './settings-panel.tsx'
import type { LoadedPuzzle } from '~/player/load-puzzle.ts'
import { computeStats, loadSavedPuzzles } from '~/player/saved-puzzles.ts'
import type { Stats } from '~/player/saved-puzzles.ts'
import { localPuzzleNumber } from '~/puzzle/puzzles.ts'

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
  const home = useRouteLoaderData<LoadedPuzzle | null>(`routes/home`)
  const openPuzzle = home?.saved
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
      <GuessCountBars ranges={stats.guessCountRanges} />
      <p className='text-sm text-muted'>
        Only puzzles solved on their own day count. Your stats are saved on this
        device.
      </p>
    </>
  )
}

/** A bar for each range of guess counts, with the most common range highlighted */
const GuessCountBars = ({ ranges }: { ranges: Stats[`guessCountRanges`] }) => {
  const mostSolves = Math.max(...ranges.map(({ count }) => count))
  return (
    <dl className='flex flex-col gap-1.5'>
      {ranges.map(({ label, count }) => (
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
  )
}
