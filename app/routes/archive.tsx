import { Link } from 'react-aria-components'
import { href } from 'react-router'
import type { Route } from './+types/archive.ts'
import { PageTitle } from '~/components/page-title.tsx'
import { localPuzzleNumber } from '~/puzzles.ts'
import { loadSavedPuzzles } from '~/saved-puzzles.ts'
import { formatGuessCount } from '~/share.ts'

export const clientLoader = () => ({
  today: localPuzzleNumber(new Date()),
  savedPuzzles: loadSavedPuzzles(),
})

export const HydrateFallback = () => (
  <p className='py-10 text-center text-muted'>Loading past puzzles…</p>
)

/** Every Puzzle up to today's, newest first, with how far the player got */
const Archive = ({ loaderData }: Route.ComponentProps) => {
  const { today, savedPuzzles } = loaderData
  const puzzles = Array.from({ length: today }, (_, index) => today - index)
  return (
    <div className='flex flex-col gap-4'>
      <PageTitle>Past puzzles</PageTitle>
      <ol className='flex flex-col gap-2'>
        {puzzles.map(puzzle => {
          const saved = savedPuzzles[puzzle]
          const status = saved
            ? saved.status === `playing`
              ? `${formatGuessCount(saved.guesses.length)} so far`
              : `Solved in ${formatGuessCount(saved.guesses.length)}`
            : `Not played`
          return (
            <li key={puzzle}>
              <Link
                href={`${href(`/`)}?puzzle=${puzzle}`}
                className='flex min-h-12 items-center justify-between rounded-xl border border-line bg-white px-4 text-ink no-underline outline-none data-focus-visible:ring-2 data-focus-visible:ring-accent data-hovered:border-muted'
              >
                <span className='font-mono'>#{puzzle}</span>
                <span className='text-sm text-muted'>
                  {puzzle === today ? `Today · ${status}` : status}
                </span>
              </Link>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
export default Archive
