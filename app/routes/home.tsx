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
import type { GuessName, Photo, PuzzleView } from '~/game.ts'
import type { TimeScale } from '~/geological-zoom.ts'
import { localPuzzleNumber } from '~/puzzles.ts'
import { loadSavedPuzzles, storeSavedPuzzles } from '~/saved-puzzles.ts'
import type { SavedPuzzle } from '~/saved-puzzles.ts'
import { formatGuessCount, writeShareText } from '~/share.ts'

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
  const savedPuzzles = loadSavedPuzzles()
  const saved = savedPuzzles[puzzle]
  const [view, names] = await Promise.all([
    fetchJson<PuzzleView>(
      `${href(`/api/puzzles/:puzzle`, { puzzle: String(puzzle) })}?guesses=${(saved?.guesses ?? []).join(`,`)}`,
    ),
    loadGuessNames(),
  ])
  const placed = savePlacedGuesses(view, saved, puzzle === today)
  if (
    placed.guesses.join(`,`) !== saved?.guesses.join(`,`) ||
    placed.status !== saved.status
  ) {
    savedPuzzles[puzzle] = placed
    storeSavedPuzzles(savedPuzzles)
  }
  return { today, puzzle, view, savedPuzzles, names }
}

// The saved puzzle as the server placed it, without any Guess it skipped,
// such as one no longer in the Guess pool. A Puzzle solved on its own day
// counts toward stats, and one solved from the Archive doesn't
const savePlacedGuesses = (
  view: PuzzleView,
  saved: SavedPuzzle | undefined,
  isToday: boolean,
): SavedPuzzle => {
  const misses = view.misses.map(({ ott }) => ott)
  if (view.status === `playing`) {
    return { guesses: misses, status: `playing` }
  }
  const wasSolved = saved !== undefined && saved.status !== `playing`
  return {
    guesses: [...misses, view.answer.ott],
    status: wasSolved ? saved.status : isToday ? `solved` : `solved-late`,
  }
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
  if (
    !Number.isSafeInteger(puzzle) ||
    puzzle < 1 ||
    !Number.isSafeInteger(ott)
  ) {
    return null
  }
  const savedPuzzles = loadSavedPuzzles()
  const saved = savedPuzzles[puzzle] ?? { guesses: [], status: `playing` }
  if (saved.status === `playing` && !saved.guesses.includes(ott)) {
    savedPuzzles[puzzle] = { ...saved, guesses: [...saved.guesses, ott] }
    storeSavedPuzzles(savedPuzzles)
  }
  return null
}

export const HydrateFallback = () => (
  <p className='py-10 text-center text-muted'>Loading today’s puzzle…</p>
)

const Home = ({ loaderData }: Route.ComponentProps) => {
  const { today, puzzle, view, savedPuzzles, names } = loaderData
  const fetcher = useFetcher()
  const [scale, setScale] = useState<TimeScale>(`zoomed`)
  const isToday = puzzle === today

  return (
    // The site header is the page's heading, so the page sets only its title
    <div className='flex min-h-full flex-col gap-3'>
      <title>{`phylogenle #${puzzle}`}</title>
      <SiteHeader puzzle={puzzle} savedPuzzles={savedPuzzles} today={today} />
      {isToday ? null : (
        <p className='text-sm text-muted'>
          A past puzzle. It doesn’t count toward your streak.
        </p>
      )}
      <StatusCards view={view} />
      <section
        aria-label='Your guesses on a geological time scale'
        className='flex flex-col gap-3 rounded-2xl border border-line bg-white p-3'
      >
        <TimeScaleToggle scale={scale} onChange={setScale} />
        <ChronogramView view={view} scale={scale} isToday={isToday} />
      </section>
      {view.status === `solved` ? (
        <SolvedCard view={view} />
      ) : (
        <div className='sticky bottom-0 mt-auto bg-paper py-3'>
          <GuessInput
            key={view.misses.length}
            names={names}
            guessedOtts={new Set(view.misses.map(({ ott }) => ott))}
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

const TIME_SCALES = [
  {
    id: `zoomed`,
    label: `Zoomed`,
    caption: `Columns are geological time. Periods that hold splits get more room, so close splits stay apart. Time runs evenly within each column.`,
  },
  {
    id: `true`,
    label: `True scale`,
    caption: `Time runs evenly across the whole axis, and each era is as wide as it was long.`,
  },
] as const

const TimeScaleToggle = ({
  scale,
  onChange,
}: {
  scale: TimeScale
  onChange: (scale: TimeScale) => void
}) => (
  <>
    <ToggleButtonGroup
      aria-label='Time scale'
      selectionMode='single'
      disallowEmptySelection
      selectedKeys={[scale]}
      onSelectionChange={keys => {
        onChange([...keys][0] as TimeScale)
      }}
      className='flex self-start rounded-xl bg-era p-1'
    >
      {TIME_SCALES.map(({ id, label }) => (
        <ToggleButton
          key={id}
          id={id}
          className='min-h-9 rounded-lg px-3 text-sm font-medium text-ink outline-none data-focus-visible:ring-2 data-focus-visible:ring-accent data-selected:bg-white data-selected:shadow-sm'
        >
          {label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
    <p className='order-last text-xs text-muted'>
      {TIME_SCALES.find(({ id }) => id === scale)!.caption}
    </p>
  </>
)

const StatusCards = ({ view }: { view: PuzzleView }) => {
  const closest = view.misses.reduce<PuzzleView[`misses`][number] | null>(
    (best, miss) =>
      best === null || miss.splitAge < best.splitAge ? miss : best,
    null,
  )
  const guessCount = view.misses.length + (view.status === `solved` ? 1 : 0)
  return (
    <div className='flex gap-2'>
      <div className='flex flex-1 flex-col rounded-xl border border-line bg-white px-3 py-2'>
        <span className='text-xs text-muted'>Guesses</span>
        <span className='font-mono text-xl'>{guessCount}</span>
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

const SolvedCard = ({
  view,
}: {
  view: Extract<PuzzleView, { status: `solved` }>
}) => {
  const [isCopied, setIsCopied] = useState(false)
  const { answer } = view
  const shareText = writeShareText({
    puzzle: view.puzzle,
    missAges: view.misses.map(({ splitAge }) => splitAge),
    isSolved: true,
  })
  return (
    <section
      aria-label='Solved'
      className='flex flex-col gap-3 rounded-2xl bg-ink p-4 text-white'
    >
      <p className='text-lg'>
        It was <strong>{answer.name}</strong>, in{` `}
        {formatGuessCount(view.misses.length + 1)}.
      </p>
      {answer.photo ? (
        <AnswerPhoto name={answer.name} photo={answer.photo} />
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

// A Wikimedia Commons photo, linking to its page there, which credits its
// author and license
const AnswerPhoto = ({ name, photo }: { name: string; photo: Photo }) => (
  <figure className='flex flex-col gap-1'>
    <img
      src={`https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(photo.file)}?width=640`}
      alt={photo.member ?? name}
      className='max-h-64 w-full rounded-xl object-cover'
    />
    <figcaption className='text-xs'>
      {photo.member ? `Pictured: ${photo.member}. ` : null}
      <a
        href={`https://commons.wikimedia.org/wiki/File:${encodeURIComponent(photo.file)}`}
        className='text-white'
      >
        Photo and license on Wikimedia Commons
      </a>
    </figcaption>
  </figure>
)
