import { Link } from 'react-aria-components'
import { href } from 'react-router'
import type { Route } from './+types/archive.ts'
import { ChevronRightIcon } from '~/components/ui/icons.tsx'
import { PageMeta } from '~/components/ui/page-meta.tsx'
import { PageTitle } from '~/components/ui/page-title.tsx'
import { decodeProgress, parsePuzzleCookie } from '~/player/puzzle-cookie.ts'
import { loadSavedPuzzles, summarizeProgress } from '~/player/saved-puzzles.ts'
import type { Progress } from '~/player/saved-puzzles.ts'
import { readTimeZoneCookie } from '~/player/time-zone-cookie.ts'
import {
  formatPuzzleDate,
  localPuzzleNumber,
  puzzleNumberInTimeZone,
} from '~/puzzle/puzzles.ts'
import { formatGuessCount } from '~/puzzle/share.ts'

/**
 * Lists the Puzzles up to the player's today with the progress the cookie
 * holds, so the page renders in full on the server. Without the cookie,
 * nothing is played
 */
export const loader = async ({ request }: Route.LoaderArgs) => {
  const header = request.headers.get(`cookie`)
  const cookie = await parsePuzzleCookie(header)
  return {
    today: puzzleNumberInTimeZone(new Date(), readTimeZoneCookie(header)),
    progress: [...decodeProgress(cookie?.progress)],
  }
}

/**
 * Reads the progress from the browser's storage, after hydration too, so a
 * stale cookie corrects itself
 */
export const clientLoader = () => ({
  today: localPuzzleNumber(new Date()),
  progress: [...summarizeProgress(loadSavedPuzzles())],
})
clientLoader.hydrate = true as const

/** Every Puzzle up to today's, newest first and by month, with its progress */
const Archive = ({ loaderData }: Route.ComponentProps) => {
  const { today } = loaderData
  const progressByPuzzle = new Map(loaderData.progress)
  const puzzles = Array.from({ length: today }, (_, index) => today - index)
  const months = Map.groupBy(puzzles, puzzle =>
    formatPuzzleDate(puzzle, { month: `long`, year: `numeric` }),
  )
  return (
    <div className='flex flex-col gap-3 pt-4.5'>
      <div className='flex flex-col gap-1 px-1'>
        <PageTitle>Past puzzles</PageTitle>
        <PageMeta
          title='Past puzzles'
          description='Play any Phylogenle puzzle you missed, from the first mystery clade to today’s.'
          path={href(`/archive`)}
        />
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
                  progress={progressByPuzzle.get(puzzle)}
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
  progress,
}: {
  puzzle: number
  isToday: boolean
  progress: Progress | undefined
}) => {
  const status = progressStatus(progress)
  return (
    <Link
      href={isToday ? href(`/`) : `${href(`/`)}?puzzle=${puzzle}`}
      className='flex min-h-16 items-center gap-3 px-3 py-2.5 text-ink no-underline focus-ring data-focus-visible:ring-inset data-hovered:bg-accent-soft'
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
          className={`flex items-center gap-1.5 text-sm ${progress ? `text-ink` : `text-muted`}`}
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
  progress: Progress | undefined,
): { label: string; dot: string } => {
  if (!progress) {
    return { label: `Not played`, dot: `border border-muted` }
  }
  return progress.isSolved
    ? {
        label: `Solved in ${formatGuessCount(progress.guessCount)}`,
        dot: `bg-accent`,
      }
    : {
        label: `In progress · ${formatGuessCount(progress.guessCount)}`,
        dot: `bg-closeness-2`,
      }
}
