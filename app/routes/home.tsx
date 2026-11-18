import { useState } from 'react'
import { Button, ToggleButton, ToggleButtonGroup } from 'react-aria-components'
import { href, useFetcher } from 'react-router'
import type { Route } from './+types/home.ts'
import { closenessOf } from '~/closeness.ts'
import { ChronogramView } from '~/components/chronogram.tsx'
import { CLOSENESS_CLASSES } from '~/components/closeness-classes.ts'
import { GuessInput } from '~/components/guess-input.tsx'
import { SiteHeader } from '~/components/site-header.tsx'
import { formatMya } from '~/format.ts'
import type { GuessName, PuzzleView } from '~/game.ts'
import type { TimeScale } from '~/geological-zoom.ts'
import { localPuzzleNumber } from '~/puzzles.ts'
import { loadSavedGames, storeSavedGames } from '~/saved-games.ts'
import { writeShareText } from '~/share.ts'

// The player's Guesses are kept in the browser, and today's Puzzle depends on
// the browser's time zone, so the page loads in the browser. `?puzzle=` picks
// a past Puzzle from the Archive
export const clientLoader = async ({ request }: Route.ClientLoaderArgs) => {
  const today = localPuzzleNumber(new Date())
  const requested = Number(new URL(request.url).searchParams.get(`puzzle`))
  const puzzle =
    Number.isSafeInteger(requested) && requested >= 1 && requested <= today
      ? requested
      : today
  const games = loadSavedGames()
  const guesses = games[puzzle]?.guesses ?? []
  const [view, names] = await Promise.all([
    fetchJson<PuzzleView>(
      `${href(`/api/puzzles/:puzzle`, { puzzle: String(puzzle) })}?guesses=${guesses.join(`,`)}`,
    ),
    loadGuessNames(),
  ])
  if (view.answer && !games[puzzle]?.isSolved) {
    games[puzzle] = { guesses, isSolved: true }
    storeSavedGames(games)
  }
  return { today, puzzle, view, games, names }
}

const fetchJson = async <T,>(url: string): Promise<T> => {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Response(null, { status: response.status })
  }
  return response.json() as Promise<T>
}

// The names change only with the game's data, so one fetch serves every
// Puzzle the player opens
let guessNames: Promise<GuessName[]> | undefined
const loadGuessNames = (): Promise<GuessName[]> => {
  guessNames ??= fetchJson<GuessName[]>(href(`/api/names`))
  return guessNames
}

// Saves a Guess in the browser, after which the loader places it
export const clientAction = async ({ request }: Route.ClientActionArgs) => {
  const form = await request.formData()
  const puzzle = Number(form.get(`puzzle`))
  const ott = Number(form.get(`ott`))
  const games = loadSavedGames()
  const game = games[puzzle] ?? { guesses: [], isSolved: false }
  if (!game.isSolved && !game.guesses.includes(ott)) {
    games[puzzle] = { ...game, guesses: [...game.guesses, ott] }
    storeSavedGames(games)
  }
  return null
}

export const HydrateFallback = () => (
  <p className='py-10 text-center text-muted'>Loading today’s puzzle…</p>
)

const Home = ({ loaderData }: Route.ComponentProps) => {
  const { today, puzzle, view, games, names } = loaderData
  const fetcher = useFetcher()
  const [scale, setScale] = useState<TimeScale>(`zoomed`)
  const isPast = puzzle !== today

  return (
    <div className='flex min-h-full flex-col gap-3'>
      <title>{`phylogenle #${puzzle}`}</title>
      <SiteHeader puzzle={puzzle} games={games} today={today} />
      {isPast ? (
        <p className='text-sm text-muted'>
          A past puzzle. It doesn’t count toward your streak.
        </p>
      ) : null}
      <StatusCards view={view} />
      <section
        aria-label='Your guesses on a geological time scale'
        className='flex flex-col gap-3 rounded-2xl border border-line bg-white p-3'
      >
        <ToggleButtonGroup
          aria-label='Time scale'
          selectionMode='single'
          disallowEmptySelection
          selectedKeys={[scale]}
          onSelectionChange={keys => {
            setScale([...keys][0] as TimeScale)
          }}
          className='flex self-start rounded-xl bg-era p-1'
        >
          {(
            [
              [`zoomed`, `Zoomed`],
              [`true`, `True scale`],
            ] as const
          ).map(([id, label]) => (
            <ToggleButton
              key={id}
              id={id}
              className='min-h-9 rounded-lg px-3 text-sm font-medium text-ink outline-none data-focus-visible:ring-2 data-focus-visible:ring-accent data-selected:bg-white data-selected:shadow-sm'
            >
              {label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <ChronogramView view={view} scale={scale} />
        <p className='text-xs text-muted'>
          {scale === `zoomed`
            ? `Columns are geological time. Periods that hold splits get more room, so close splits stay apart. Time runs evenly within each column.`
            : `Time runs evenly across the whole axis, and each era is as wide as it was long.`}
        </p>
      </section>
      {view.answer ? (
        <SolvedCard view={view} />
      ) : (
        <div className='sticky bottom-0 mt-auto bg-paper py-3'>
          <GuessInput
            key={view.guesses.length}
            names={names}
            guessedOtts={new Set(view.guesses.map(({ ott }) => ott))}
            onGuess={ott => {
              void fetcher.submit(
                { puzzle, ott },
                { method: `post`, action: `${href(`/`)}?index` },
              )
            }}
          />
        </div>
      )}
    </div>
  )
}
export default Home

const StatusCards = ({ view }: { view: PuzzleView }) => {
  const wrongGuesses = view.answer ? view.guesses.slice(0, -1) : view.guesses
  const closest = wrongGuesses.reduce<PuzzleView[`guesses`][number] | null>(
    (best, guess) =>
      best === null || guess.splitAge < best.splitAge ? guess : best,
    null,
  )
  return (
    <div className='flex gap-2'>
      <div className='flex flex-1 flex-col rounded-xl border border-line bg-white px-3 py-2'>
        <span className='text-xs text-muted'>Guesses</span>
        <span className='font-mono text-xl'>{view.guesses.length}</span>
      </div>
      <div
        className={`flex flex-2 flex-col rounded-xl px-3 py-2 ${
          closest === null
            ? `border border-line bg-white`
            : CLOSENESS_CLASSES[closenessOf(closest.splitAge)]
        }`}
      >
        <span className='text-xs'>Closest split</span>
        <span className='truncate text-xl'>
          {closest === null ? (
            `–`
          ) : (
            <>
              <span className='font-mono'>
                {formatMya(closest.splitAge)} mya
              </span>
              {` `}· {closest.name}
            </>
          )}
        </span>
      </div>
    </div>
  )
}

const SolvedCard = ({ view }: { view: PuzzleView }) => {
  const [isCopied, setIsCopied] = useState(false)
  const answer = view.answer!
  const shareText = writeShareText({
    puzzle: view.puzzle,
    splitAges: view.guesses.map(({ splitAge }) => splitAge),
    isSolved: true,
  })
  return (
    <section
      aria-label='Solved'
      className='flex flex-col gap-3 rounded-2xl bg-ink p-4 text-white'
    >
      <p className='text-lg'>
        It was <strong>{answer.name}</strong>, in {view.guesses.length}
        {` `}
        {view.guesses.length === 1 ? `guess` : `guesses`}.
      </p>
      {answer.image ? (
        <figure className='flex flex-col gap-1'>
          <img
            src={`https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(answer.image)}?width=640`}
            alt={answer.name}
            className='max-h-64 w-full rounded-xl object-cover'
          />
          <figcaption className='text-xs'>
            <a
              href={`https://commons.wikimedia.org/wiki/File:${encodeURIComponent(answer.image)}`}
              className='text-white'
            >
              Photo and license on Wikimedia Commons
            </a>
          </figcaption>
        </figure>
      ) : null}
      <pre className='rounded-xl bg-white/10 p-3 font-mono text-sm whitespace-pre-wrap'>
        {shareText}
      </pre>
      <Button
        onPress={() => {
          void navigator.clipboard.writeText(shareText).then(() => {
            setIsCopied(true)
          })
        }}
        className='min-h-12 rounded-full bg-accent font-medium text-white outline-none data-focus-visible:ring-2 data-focus-visible:ring-white'
      >
        {isCopied ? `Copied` : `Copy your result`}
      </Button>
    </section>
  )
}
