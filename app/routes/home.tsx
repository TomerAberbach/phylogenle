import { useState } from 'react'
import {
  Button,
  Link,
  ToggleButton,
  ToggleButtonGroup,
} from 'react-aria-components'
import { href, useFetcher } from 'react-router'
import type { Route } from './+types/home.ts'
import { closenessOf } from '~/closeness.ts'
import { ChronogramView } from '~/components/chronogram.tsx'
import { CLOSENESS_CLASSES } from '~/components/closeness-classes.ts'
import { GuessInput } from '~/components/guess-input.tsx'
import { ArrowRightIcon } from '~/components/icons.tsx'
import { formatMya } from '~/format.ts'
import type { GuessName, Mode, Photo, PuzzleView } from '~/game.ts'
import type { TimeScale } from '~/geological-zoom.ts'
import {
  formatPuzzleDate,
  localPuzzleNumber,
  parsePuzzleNumber,
} from '~/puzzles.ts'
import { loadSavedPuzzles, storeSavedPuzzles } from '~/saved-puzzles.ts'
import type { SavedPuzzle } from '~/saved-puzzles.ts'
import { loadSettings } from '~/settings.ts'
import { formatGuessCount, writeShareText } from '~/share.ts'

/**
 * The player's Guesses are kept in the browser, and today's Puzzle depends on
 * the browser's time zone, so the page loads in the browser. `?puzzle=` picks
 * a past Puzzle from the Archive
 */
export const clientLoader = async ({ request }: Route.ClientLoaderArgs) => {
  const guessed = guessedPuzzle
  guessedPuzzle = undefined
  const names = loadGuessNames()
  const { today, puzzle, view } = await fetchPuzzleView(
    guessed?.puzzle ??
      parsePuzzleNumber(new URL(request.url).searchParams.get(`puzzle`)),
  )
  const isToday = guessed?.isToday ?? puzzle === today
  const savedPuzzles = loadSavedPuzzles()
  const saved = savedPuzzles[puzzle]
  const placed = placeSavedPuzzle(view, saved, isToday)
  if (
    placed.guesses.join(`,`) !== saved?.guesses.join(`,`) ||
    placed.status !== saved.status
  ) {
    savedPuzzles[puzzle] = placed
    storeSavedPuzzles(savedPuzzles)
  }
  return {
    puzzle,
    isToday,
    view,
    savedPuzzles,
    // The server places every Guess but a Refused guess
    refusedName:
      guessed && !placed.guesses.includes(guessed.ott) ? guessed.name : null,
    names: await names,
  }
}

/**
 * The Guess just made, by OTT and the name the player picked. The reload after
 * the Guess shows its Puzzle, and counts it as the player's today if it was
 * when they guessed, even after midnight has passed since
 */
let guessedPuzzle:
  { puzzle: number; isToday: boolean; ott: number; name: string } | undefined

/**
 * Places the saved Guesses on the requested Puzzle, or else on today's. A
 * device whose clock runs ahead of every time zone gets the day before, which
 * the server serves
 */
const fetchPuzzleView = async (
  requested: number | null,
): Promise<{ today: number; puzzle: number; view: PuzzleView }> => {
  const localToday = localPuzzleNumber(new Date())
  for (const today of [localToday, localToday - 1]) {
    const puzzle = requested !== null && requested <= today ? requested : today
    const saved = loadSavedPuzzles()[puzzle]
    const params = new URLSearchParams({
      guesses: (saved?.guesses ?? []).join(`,`),
      mode: saved?.mode ?? loadSettings().mode,
    })
    const response = await fetch(
      `${href(`/api/puzzles/:puzzle`, { puzzle: String(puzzle) })}?${params}`,
    )
    if (response.ok) {
      return { today, puzzle, view: (await response.json()) as PuzzleView }
    }
    if (response.status !== 404 || puzzle !== today || today === 1) {
      throw new Response(null, { status: response.status })
    }
  }
  throw new Response(null, { status: 404 })
}

/**
 * The saved puzzle as the server placed it, without any Guess it skipped,
 * such as a Refused guess or one no longer in the Guess pool. A Puzzle solved
 * on its own day counts toward stats, and one solved from the Archive doesn't
 */
const placeSavedPuzzle = (
  view: PuzzleView,
  saved: SavedPuzzle | undefined,
  isToday: boolean,
): SavedPuzzle => {
  const misses = view.misses.map(({ ott }) => ott)
  const mode: Mode = saved?.mode ?? loadSettings().mode
  if (view.status === `playing`) {
    return { guesses: misses, status: `playing`, mode }
  }
  const wasSolved = saved !== undefined && saved.status !== `playing`
  return {
    guesses: [...misses, view.answer.ott],
    status: wasSolved ? saved.status : isToday ? `solved` : `solved-late`,
    mode,
  }
}

/**
 * The names change only with the game's data, so one fetch serves every
 * Puzzle the player opens. A failed fetch is tried again on the next load
 */
let guessNames: Promise<GuessName[]> | undefined
const loadGuessNames = (): Promise<GuessName[]> => {
  guessNames ??= fetch(href(`/api/names`)).then(
    response => {
      if (!response.ok) {
        guessNames = undefined
        throw new Response(null, { status: response.status })
      }
      return response.json() as Promise<GuessName[]>
    },
    (error: unknown) => {
      guessNames = undefined
      throw error
    },
  )
  return guessNames
}

/**
 * Saves a Guess in the browser, after which the loader places it. The
 * Puzzle's first Guess sets its mode from the player's settings
 */
export const clientAction = async ({ request }: Route.ClientActionArgs) => {
  const form = await request.formData()
  const puzzle = parsePuzzleNumber(form.get(`puzzle`))
  const ott = Number(form.get(`ott`))
  const name = form.get(`name`)
  if (
    puzzle === null ||
    !Number.isSafeInteger(ott) ||
    typeof name !== `string`
  ) {
    return null
  }
  guessedPuzzle = { puzzle, isToday: form.get(`isToday`) === `true`, ott, name }
  const savedPuzzles = loadSavedPuzzles()
  const saved = savedPuzzles[puzzle]
  const { guesses, status, mode } =
    saved && saved.guesses.length > 0
      ? saved
      : ({
          guesses: [],
          status: `playing`,
          mode: loadSettings().mode,
        } satisfies SavedPuzzle)
  if (status === `playing` && !guesses.includes(ott)) {
    savedPuzzles[puzzle] = { guesses: [...guesses, ott], status, mode }
    storeSavedPuzzles(savedPuzzles)
  }
  return null
}

export const HydrateFallback = () => (
  <p className='py-10 text-center text-muted'>Loading today’s puzzle…</p>
)

const Home = ({ loaderData }: Route.ComponentProps) => {
  const { puzzle, isToday, view, savedPuzzles, refusedName, names } = loaderData
  const fetcher = useFetcher()
  const [scale, setScale] = useState<TimeScale>(() => loadSettings().timeScale)

  return (
    <div className='flex min-h-full flex-col gap-3'>
      <title>{`phylogenle #${puzzle}`}</title>
      <div className='flex min-h-6 items-center gap-2 pt-1.5'>
        <h1 className='text-sm whitespace-nowrap text-muted'>
          <span className='font-semibold text-ink'>Clade&nbsp;#{puzzle}</span>
          <span className='mx-0.5'>{` · `}</span>
          {formatPuzzleDate(puzzle)}
        </h1>
        {isToday ? null : (
          <Link
            href={href(`/`)}
            aria-label='Today’s puzzle'
            className='ml-auto inline-flex items-center gap-1 text-sm font-semibold whitespace-nowrap'
          >
            Today
            <ArrowRightIcon />
          </Link>
        )}
      </div>
      <StatusCards view={view} />
      <section
        aria-label='Your guesses on a geological time scale'
        className='flex flex-col gap-3 rounded-2xl border border-line bg-white p-3'
      >
        <TimeScaleToggle scale={scale} onChange={setScale} />
        <ChronogramView view={view} scale={scale} isToday={isToday} />
      </section>
      {view.status === `solved` ? (
        <SolvedCard
          view={view}
          mode={savedPuzzles[puzzle]?.mode ?? `default`}
        />
      ) : (
        <div className='sticky bottom-0 mt-auto flex flex-col gap-2 bg-paper py-3'>
          {refusedName === null ? null : (
            <RefusedGuess name={refusedName} view={view} />
          )}
          <GuessInput
            key={view.misses.length}
            names={names}
            guessedOtts={new Set(view.misses.map(({ ott }) => ott))}
            onGuess={(ott, name) => {
              void fetcher.submit(
                { puzzle, ott, name, isToday },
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

/** Names the closest Miss, which a Refused guess wasn't closer than */
const RefusedGuess = ({ name, view }: { name: string; view: PuzzleView }) => {
  const closest = closestMiss(view)
  return (
    <output className='px-1 text-sm'>
      <strong>{name}</strong> isn’t closer than{` `}
      <strong>{closest?.name}</strong>, so it doesn’t count. Try a closer
      relative.
    </output>
  )
}

const closestMiss = (view: PuzzleView): PuzzleView[`misses`][number] | null =>
  view.misses.reduce<PuzzleView[`misses`][number] | null>(
    (best, miss) =>
      best === null || miss.splitAge < best.splitAge ? miss : best,
    null,
  )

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
  const closest = closestMiss(view)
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
  mode,
}: {
  view: Extract<PuzzleView, { status: `solved` }>
  mode: Mode
}) => {
  const [isCopied, setIsCopied] = useState(false)
  const { answer } = view
  const shareText = writeShareText({
    puzzle: view.puzzle,
    missAges: view.misses.map(({ splitAge }) => splitAge),
    mode,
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

/**
 * A Wikimedia Commons photo, linking to its page there, which credits its
 * author and license
 */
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
