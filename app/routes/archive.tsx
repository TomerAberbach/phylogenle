import { Link } from 'react-aria-components'
import { href } from 'react-router'
import type { Route } from './+types/archive.ts'
import { PageTitle } from '~/components/page-title.tsx'
import { localPuzzleNumber } from '~/puzzles.ts'
import { loadSavedGames } from '~/saved-games.ts'

export const clientLoader = () => ({
  today: localPuzzleNumber(new Date()),
  games: loadSavedGames(),
})

export const HydrateFallback = () => (
  <p className='py-10 text-center text-muted'>Loading past puzzles…</p>
)

// Every Puzzle up to today's, newest first, with how far the player got
const Archive = ({ loaderData }: Route.ComponentProps) => {
  const { today, games } = loaderData
  const puzzles = Array.from({ length: today }, (_, index) => today - index)
  return (
    <div className='flex flex-col gap-4'>
      <PageTitle>Past puzzles</PageTitle>
      <ol className='flex flex-col gap-2'>
        {puzzles.map(puzzle => {
          const game = games[puzzle]
          const status = game?.isSolved
            ? `Solved in ${game.guesses.length}`
            : game
              ? `${game.guesses.length} guesses so far`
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
