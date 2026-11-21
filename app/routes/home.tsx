import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Button,
  DialogTrigger,
  Link,
  ToggleButton,
  ToggleButtonGroup,
} from 'react-aria-components'
import { href, useFetcher, useRevalidator } from 'react-router'
import type { Route } from './+types/home.ts'
import { closenessOf } from '~/closeness.ts'
import { ChronogramView } from '~/components/chronogram.tsx'
import { CLOSENESS_CLASSES } from '~/components/closeness-classes.ts'
import { GuessInput } from '~/components/guess-input.tsx'
import { ClosenessScale, HowToPlay } from '~/components/how-to-play.tsx'
import { AlertIcon, ArrowRightIcon } from '~/components/icons.tsx'
import { PageTitle } from '~/components/page-title.tsx'
import { Sheet } from '~/components/sheet.tsx'
import { SolvedCard } from '~/components/solved-card.tsx'
import { formatMya } from '~/format.ts'
import { loadGame } from '~/game.server.ts'
import type { GuessName, Mode, PuzzleView } from '~/game.ts'
import type { TimeScale } from '~/geological-zoom.ts'
import { parsePuzzleCookie, updatePuzzleCookie } from '~/puzzle-cookie.ts'
import {
  formatPuzzleDate,
  localPuzzleNumber,
  MAX_GUESSES,
  newestPuzzleNumber,
  parsePuzzleNumber,
  puzzleNumberInTimeZone,
} from '~/puzzles.ts'
import { loadSavedPuzzles, storeSavedPuzzles } from '~/saved-puzzles.ts'
import type { SavedPuzzle } from '~/saved-puzzles.ts'
import { loadSettings } from '~/settings.ts'

/**
 * Renders the Puzzle the cookie holds, when it's the one requested: `?puzzle=`
 * or the player's today. Otherwise it returns null, and the browser loads the
 * Puzzle from its storage
 */
export const loader = ({ request }: Route.LoaderArgs) => {
  const cookie = parsePuzzleCookie(request.headers.get(`cookie`))
  if (!cookie) {
    return null
  }
  const now = new Date()
  const localToday = puzzleNumberInTimeZone(now, cookie.timeZone)
  if (localToday === null) {
    return null
  }
  // No time zone is ahead of the newest Puzzle
  const today = Math.min(localToday, newestPuzzleNumber(now))
  const requested = parsePuzzleNumber(
    new URL(request.url).searchParams.get(`puzzle`),
  )
  const puzzle = requested !== null && requested <= today ? requested : today
  if (cookie.puzzle !== puzzle) {
    return null
  }
  const { saved } = cookie
  return {
    puzzle,
    isToday: puzzle === today,
    view: loadGame().viewPuzzle(
      puzzle,
      saved.guesses.slice(0, MAX_GUESSES),
      saved.mode,
    ),
    savedPuzzles: { [puzzle]: saved },
    refusedName: null,
    timeScale: cookie.timeScale,
  }
}

/**
 * The page holds the player's Guesses, and a solved one the Answer, so no
 * cache may store it
 */
export const headers: Route.HeadersFunction = () => ({
  'cache-control': `no-store`,
})

/**
 * Places the player's Guesses from the browser's storage, and copies them
 * into the cookie for the server's next render. `?puzzle=` picks a past
 * Puzzle from the Archive
 */
export const clientLoader = async ({ request }: Route.ClientLoaderArgs) => {
  const guessed = guessedPuzzle
  guessedPuzzle = undefined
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
  const { timeScale } = loadSettings()
  updatePuzzleCookie({
    timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
    timeScale,
    puzzle,
    saved: placed,
  })
  return {
    puzzle,
    isToday,
    view,
    savedPuzzles,
    // The server places every Guess but a Refused guess
    refusedName:
      guessed && !placed.guesses.includes(guessed.ott) ? guessed.name : null,
    timeScale,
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

/** Every name players can type, once loaded, and an empty list until then */
const useGuessNames = (): GuessName[] => {
  const [names, setNames] = useState<GuessName[]>([])
  useEffect(() => {
    let isCurrent = true
    loadGuessNames().then(
      loaded => {
        if (isCurrent) {
          setNames(loaded)
        }
      },
      () => {
        // Typing shows no matches, and the next load tries again
      },
    )
    return () => {
      isCurrent = false
    }
  }, [])
  return names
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

/** Shapes where the date, the closest relative, and the tree will be */
export const HydrateFallback = () => (
  <div aria-busy className='flex flex-col gap-3 pt-1.5'>
    <div className='h-4.5 w-44 rounded-md bg-era-alt' />
    <div className='h-23 rounded-2xl bg-era' />
    <div className='h-75 rounded-2xl bg-era' />
    <p className='mt-1 text-center text-sm text-muted'>Growing today’s tree…</p>
  </div>
)

/** The Puzzle couldn't load, though the Guesses are safe in the browser */
export const ErrorBoundary = () => {
  const revalidator = useRevalidator()
  return (
    <div className='mt-2 flex flex-col gap-2.5 rounded-2xl border border-line bg-white px-4.5 py-5'>
      <span className='text-accent'>
        <AlertIcon />
      </span>
      <PageTitle>Today’s puzzle is a missing link</PageTitle>
      <p className='text-muted'>
        The game’s server didn’t answer. Your guesses so far are saved on this
        device.
      </p>
      <Button
        onPress={() => {
          void revalidator.revalidate()
        }}
        isPending={revalidator.state === `loading`}
        className='mt-1 h-12 self-start rounded-full bg-accent px-5.5 font-semibold text-white outline-none data-focus-visible:ring-2 data-focus-visible:ring-accent data-focus-visible:ring-offset-2 data-pending:opacity-70'
      >
        Try again
      </Button>
    </div>
  )
}

/** The page fills the screen, so the tree takes the room the rest leaves */
export const handle = { fillsScreen: true }

const Home = ({ loaderData }: Route.ComponentProps) =>
  // Without the cookie, the server rendered nothing to show yet
  loaderData === null ? (
    <LoadInBrowser />
  ) : (
    <Puzzle key={loaderData.puzzle} data={loaderData} />
  )

/** Runs the browser's loader, which reads the player's Guesses */
const LoadInBrowser = () => {
  const revalidator = useRevalidator()
  // The revalidator changes as its state does, so this runs it only once
  const hasStarted = useRef(false)
  useEffect(() => {
    if (!hasStarted.current) {
      hasStarted.current = true
      void revalidator.revalidate()
    }
  }, [revalidator])
  return <HydrateFallback />
}
export default Home

const Puzzle = ({
  data: { puzzle, isToday, view, savedPuzzles, refusedName, timeScale },
}: {
  data: NonNullable<Route.ComponentProps[`loaderData`]>
}) => {
  const fetcher = useFetcher()
  const names = useGuessNames()
  const [scale, setScale] = useState<TimeScale>(timeScale)
  const [isTyping, setIsTyping] = useState(false)
  // Counts the Guesses made on this page, which a Refused guess also changes
  const [guessKey, setGuessKey] = useState(0)
  const isFirstVisit = view.status === `playing` && view.misses.length === 0
  const guessedOtts = useMemo(
    () => new Set(view.misses.map(({ ott }) => ott)),
    [view],
  )

  return (
    <div className='flex min-h-0 flex-1 flex-col gap-2.5'>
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
      {view.status === `solved` ? (
        <SolvedCard
          view={view}
          mode={savedPuzzles[puzzle]?.mode ?? `default`}
          isToday={isToday}
        />
      ) : isFirstVisit ? null : (
        <ClosestCard view={view} />
      )}
      {isFirstVisit ? (
        <IntroCard />
      ) : (
        <section
          aria-labelledby='tree-heading'
          className='flex min-h-48 flex-1 flex-col gap-1.5 rounded-2xl border border-line bg-white px-3 py-2.5'
        >
          <div className='flex items-center justify-between'>
            <h2 id='tree-heading' className='text-sm font-semibold'>
              Your phylogeny
            </h2>
            <TimeScaleToggle scale={scale} onChange={setScale} />
          </div>
          <ChronogramView view={view} scale={scale} isTyping={isTyping} />
        </section>
      )}
      {view.status === `solved` ? null : (
        <div className='mt-auto bg-paper pt-1'>
          <GuessInput
            key={guessKey}
            names={names}
            guessedOtts={guessedOtts}
            status={
              refusedName === null ? (
                isFirstVisit ? (
                  <p className='px-1 text-sm text-muted'>
                    Matching names show up here as you type.
                  </p>
                ) : (
                  <LastGuess view={view} />
                )
              ) : (
                <RefusedGuess name={refusedName} view={view} />
              )
            }
            onGuess={(ott, name) => {
              // The new key remounts the box without a blur
              setGuessKey(key => key + 1)
              setIsTyping(false)
              void fetcher.submit(
                { puzzle, ott, name, isToday },
                { method: `post`, action: `${href(`/`)}?index` },
              )
            }}
            onTypingChange={setIsTyping}
          />
        </div>
      )}
    </div>
  )
}

type Miss = PuzzleView[`misses`][number]

const closestMiss = (view: PuzzleView): Miss | null =>
  view.misses.reduce<Miss | null>(
    (best, miss) =>
      best === null || miss.splitAge < best.splitAge ? miss : best,
    null,
  )

/** Names the closest Miss, which a Refused guess wasn't closer than */
const RefusedGuess = ({ name, view }: { name: string; view: PuzzleView }) => (
  <output className='px-1 text-sm'>
    <strong>{name}</strong> isn’t closer than{` `}
    <strong>{closestMiss(view)?.name}</strong>, so it doesn’t count.
    <br />
    Try a closer relative.
  </output>
)

/** The latest Miss, and how it compares with the closest */
const LastGuess = ({ view }: { view: PuzzleView }) => {
  const latest = view.misses.at(-1)
  const closest = closestMiss(view)
  if (!latest || !closest) {
    return null
  }
  const note =
    latest === closest
      ? `your closest yet`
      : latest.splitAge === closest.splitAge
        ? `as close as ${closest.name}`
        : `${closest.name} is still closest`
  return (
    <output className='flex items-center gap-2 px-1 text-sm whitespace-nowrap text-muted'>
      <span
        aria-hidden
        className={`size-3.5 shrink-0 rounded ${CLOSENESS_CLASSES[closenessOf(latest.splitAge)]}`}
      />
      <span className='truncate'>
        <strong className='text-ink'>{latest.name}</strong>
        {` · `}
        <span className='font-mono'>{formatMya(latest.splitAge)}</span> Mya
        {` · `}
        {note}
      </span>
    </output>
  )
}

const ClosestCard = ({ view }: { view: PuzzleView }) => {
  const closest = closestMiss(view)!
  const guessCount = view.misses.length
  return (
    <section
      aria-label='Closest relative so far'
      className={`flex shrink-0 flex-col rounded-2xl px-3.5 py-2.5 ${CLOSENESS_CLASSES[closenessOf(closest.splitAge)]}`}
    >
      <div className='flex items-baseline justify-between gap-3 text-xs'>
        <span className='font-medium'>Closest relative so far</span>
        <span>
          <span className='font-mono text-sm font-medium'>{guessCount}</span>
          {` `}
          {guessCount === 1 ? `guess` : `guesses`}
        </span>
      </div>
      <span className='truncate text-xl font-bold'>{closest.name}</span>
      <span className='text-sm'>
        Common ancestor lived{` `}
        <span className='font-mono font-medium'>
          {formatMya(closest.splitAge)}
        </span>
        {` `}
        million years ago.
      </span>
    </section>
  )
}

const IntroStep = ({
  number,
  children,
}: {
  number: number
  children: React.ReactNode
}) => (
  <li className='flex gap-3'>
    <span
      aria-hidden
      className='flex size-6.5 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-bold text-white'
    >
      {number}
    </span>
    <span>{children}</span>
  </li>
)

/** What the game is, in place of the empty tree before the first Guess */
const IntroCard = () => (
  <section
    aria-labelledby='intro-heading'
    className='flex flex-col gap-3.5 rounded-2xl border border-line bg-white px-4 pt-4.5 pb-4'
  >
    <h2 id='intro-heading' className='text-2xl font-bold'>
      Find today’s mystery clade
    </h2>
    <ol className='flex flex-col gap-3'>
      <IntroStep number={1}>
        Guess a{` `}
        <strong>
          <a href='https://en.wikipedia.org/wiki/Clade'>clade</a>
        </strong>
        , like <strong>sharks</strong>, <strong>roses</strong>, or{` `}
        <strong>lions</strong>. A clade is an ancestor and all its descendants.
      </IntroStep>
      <IntroStep number={2}>
        Each guess joins the tree at the{` `}
        <strong>
          <a href='https://en.wikipedia.org/wiki/Most_recent_common_ancestor'>
            most recent common ancestor
          </a>
        </strong>
        {` `}it shares with the mystery clade, dated in millions of years.
      </IntroStep>
      <IntroStep number={3}>
        The more recent the ancestor, the closer the relative. Keep guessing
        closer relatives until you name the clade.
      </IntroStep>
    </ol>
    <div className='flex flex-col gap-1.5'>
      <ClosenessScale />
      <div className='flex justify-between text-xs text-muted'>
        <span>Distant relative</span>
        <span>Close relative</span>
      </div>
    </div>
    <DialogTrigger>
      <Button className='self-start text-sm font-semibold text-accent underline underline-offset-2 outline-none data-focus-visible:ring-2 data-focus-visible:ring-accent'>
        How to play
      </Button>
      <Sheet title='How to play'>
        <HowToPlay />
      </Sheet>
    </DialogTrigger>
  </section>
)

const TIME_SCALES = [
  { id: `zoomed`, label: `Zoomed` },
  { id: `true`, label: `To scale` },
] as const

const TimeScaleToggle = ({
  scale,
  onChange,
}: {
  scale: TimeScale
  onChange: (scale: TimeScale) => void
}) => (
  <ToggleButtonGroup
    aria-label='Time axis'
    selectionMode='single'
    disallowEmptySelection
    selectedKeys={[scale]}
    onSelectionChange={keys => {
      onChange([...keys][0] as TimeScale)
    }}
    className='flex rounded-xl bg-era p-0.5'
  >
    {TIME_SCALES.map(({ id, label }) => (
      <ToggleButton
        key={id}
        id={id}
        className='h-8 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap text-ink outline-none data-focus-visible:ring-2 data-focus-visible:ring-accent data-selected:bg-white data-selected:shadow-sm'
      >
        {label}
      </ToggleButton>
    ))}
  </ToggleButtonGroup>
)
