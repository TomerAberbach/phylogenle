import { Link } from 'react-aria-components'
import { href } from 'react-router'
import type { Route } from './+types/archive.ts'
import { ChevronRightIcon } from '~/components/ui/icons.tsx'
import { PageTitle } from '~/components/ui/page-title.tsx'
import { loadSavedPuzzles } from '~/player/saved-puzzles.ts'
import type { SavedPuzzle } from '~/player/saved-puzzles.ts'
import { formatPuzzleDate, localPuzzleNumber } from '~/puzzle/puzzles.ts'
import { formatGuessCount } from '~/puzzle/share.ts'

export const clientLoader = () => ({
  today: localPuzzleNumber(new Date()),
  savedPuzzles: loadSavedPuzzles(),
})

export const HydrateFallback = () => (
  <p className='py-10 text-center text-muted'>Loading past puzzles…</p>
)

/** Every Puzzle up to today's, newest first and by month, with its progress */
const Archive = ({ loaderData }: Route.ComponentProps) => {
  const { today, savedPuzzles } = loaderData
  const puzzles = Array.from({ length: today }, (_, index) => today - index)
  const months = Map.groupBy(puzzles, puzzle =>
    formatPuzzleDate(puzzle, { month: `long`, year: `numeric` }),
  )
  return (
    <div className='flex flex-col gap-3 pt-4.5'>
      <div className='flex flex-col gap-1 px-1'>
        <PageTitle>Past puzzles</PageTitle>
        <p className='text-sm text-muted'>
          Play any puzzle you missed. Past puzzles don’t count toward your
          streak.
        </p>
      </div>
      {[...months].map(([month, monthPuzzles]) => (
        <section key={month} className='flex flex-col gap-2'>
          <h2 className='mx-1 mt-1.5 text-sm font-semibold tracking-wider text-muted uppercase'>
            {month}
          </h2>
          <ul className='divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white'>
            {monthPuzzles.map(puzzle => (
              <li key={puzzle}>
                <PuzzleRow
                  puzzle={puzzle}
                  isToday={puzzle === today}
                  saved={savedPuzzles[puzzle]}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className='mx-1 text-sm text-muted'>
        The first puzzle, Clade&nbsp;#1, was on{` `}
        {formatPuzzleDate(1, {
          weekday: `long`,
          month: `long`,
          day: `numeric`,
          year: `numeric`,
        })}
        .
      </p>
    </div>
  )
}
export default Archive

const PuzzleRow = ({
  puzzle,
  isToday,
  saved,
}: {
  puzzle: number
  isToday: boolean
  saved: SavedPuzzle | undefined
}) => {
  const status = progressStatus(saved)
  return (
    <Link
      href={isToday ? href(`/`) : `${href(`/`)}?puzzle=${puzzle}`}
      className='flex min-h-16 items-center gap-3 px-3 py-2.5 text-ink no-underline outline-none data-focus-visible:ring-2 data-focus-visible:ring-accent data-focus-visible:ring-inset data-hovered:bg-accent-soft'
    >
      <span
        aria-hidden
        className='flex w-11 shrink-0 flex-col items-center rounded-lg bg-era py-1'
      >
        <span className='text-3xs font-semibold tracking-wider text-muted uppercase'>
          {formatPuzzleDate(puzzle, { weekday: `short` })}
        </span>
        <span className='text-lg leading-tight font-bold'>
          {formatPuzzleDate(puzzle, { day: `numeric` })}
        </span>
      </span>
      <span className='flex min-w-0 flex-1 flex-col gap-0.5'>
        <span className='font-semibold'>
          Clade&nbsp;#{puzzle}
          {isToday ? (
            <span className='font-medium text-muted'>{` · Today`}</span>
          ) : null}
        </span>
        <span
          className={`flex items-center gap-1.5 text-sm ${saved ? `text-ink` : `text-muted`}`}
        >
          <span aria-hidden className={`size-2 rounded-full ${status.dot}`} />
          {status.label}
        </span>
      </span>
      <span className='text-muted'>
        <ChevronRightIcon />
      </span>
    </Link>
  )
}

/** A Puzzle's progress as a label and the classes of the dot beside it */
const progressStatus = (
  saved: SavedPuzzle | undefined,
): { label: string; dot: string } => {
  if (!saved) {
    return { label: `Not played`, dot: `border border-muted` }
  }
  return saved.status === `playing`
    ? {
        label: `In progress · ${formatGuessCount(saved.guesses.length)}`,
        dot: `bg-closeness-2`,
      }
    : {
        label: `Solved in ${formatGuessCount(saved.guesses.length)}`,
        dot: `bg-accent`,
      }
}
