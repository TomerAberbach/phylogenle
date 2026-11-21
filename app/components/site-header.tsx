import { Button, DialogTrigger, Link } from 'react-aria-components'
import { href } from 'react-router'
import { CalendarIcon, HelpIcon, SettingsIcon, StatsIcon } from './icons.tsx'
import { ModalDialog } from './modal.tsx'
import { SettingsPanel } from './settings-panel.tsx'
import { computeStats } from '~/saved-puzzles.ts'
import type { SavedPuzzles } from '~/saved-puzzles.ts'

const ICON_BUTTON_CLASSES = `flex size-11 items-center justify-center rounded-full text-ink outline-none data-focus-visible:ring-2 data-focus-visible:ring-accent data-hovered:bg-line`

export const SiteHeader = ({
  puzzle,
  savedPuzzles,
  today,
}: {
  puzzle: number
  savedPuzzles: SavedPuzzles
  today: number
}) => {
  const saved = savedPuzzles[puzzle]
  return (
    <header className='flex items-center justify-between'>
      <div className='flex items-baseline gap-2'>
        <h1 className='text-2xl font-bold tracking-tight'>
          <Link
            href={href(`/`)}
            className='text-ink no-underline outline-none data-focus-visible:ring-2 data-focus-visible:ring-accent'
          >
            phylogenle
          </Link>
        </h1>
        <span className='font-mono text-sm text-muted'>#{puzzle}</span>
      </div>
      <nav aria-label='Game menu' className='flex'>
        <Link
          href={href(`/archive`)}
          aria-label='Past puzzles'
          className={ICON_BUTTON_CLASSES}
        >
          <CalendarIcon />
        </Link>
        <DialogTrigger>
          <Button aria-label='Statistics' className={ICON_BUTTON_CLASSES}>
            <StatsIcon />
          </Button>
          <ModalDialog title='Statistics'>
            <StatsSummary savedPuzzles={savedPuzzles} today={today} />
          </ModalDialog>
        </DialogTrigger>
        <DialogTrigger>
          <Button aria-label='How to play' className={ICON_BUTTON_CLASSES}>
            <HelpIcon />
          </Button>
          <ModalDialog title='How to play'>
            <HowToPlay />
          </ModalDialog>
        </DialogTrigger>
        <DialogTrigger>
          <Button aria-label='Settings' className={ICON_BUTTON_CLASSES}>
            <SettingsIcon />
          </Button>
          <ModalDialog title='Settings'>
            <SettingsPanel
              lockedHardMode={
                saved && saved.guesses.length > 0 ? saved.mode === `hard` : null
              }
            />
          </ModalDialog>
        </DialogTrigger>
      </nav>
    </header>
  )
}

const StatsSummary = ({
  savedPuzzles,
  today,
}: {
  savedPuzzles: SavedPuzzles
  today: number
}) => {
  const stats = computeStats(savedPuzzles, today)
  const figures = [
    { label: `Solved`, value: String(stats.solved) },
    { label: `Current streak`, value: String(stats.currentStreak) },
    { label: `Longest streak`, value: String(stats.longestStreak) },
    {
      label: `Average guesses`,
      value:
        stats.averageGuesses === null ? `–` : stats.averageGuesses.toFixed(1),
    },
  ]
  return (
    <dl className='grid grid-cols-2 gap-3'>
      {figures.map(({ label, value }) => (
        <div key={label} className='rounded-xl bg-paper p-3'>
          <dt className='text-xs text-muted'>{label}</dt>
          <dd className='font-mono text-2xl'>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

const HowToPlay = () => (
  <div className='flex flex-col gap-3 text-sm'>
    <p>
      Each day has a hidden clade: a group of living things, like owls, roses,
      or mushrooms. Guess it by naming other clades.
    </p>
    <p>
      Each guess joins the tree at the time it split from today’s clade, in
      millions of years ago (mya). The darker its color, the closer you are.
      Guess closer relatives to close in.
    </p>
    <p>
      Only a closer relative than your best so far counts, unless you turn on
      Hard mode in Settings.
    </p>
    <p>
      The tree’s columns are geological time. The zoomed scale widens the
      periods where your guesses split, so close splits stay apart. Switch to
      the true scale to see time drawn evenly.
    </p>
    <Link href={href(`/about`)} className='font-medium'>
      About the data
    </Link>
  </div>
)
