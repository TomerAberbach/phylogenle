import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, DialogTrigger, Link } from 'react-aria-components'
import { href, useFetcher, useRevalidator } from 'react-router'
import type { Route } from './+types/home.ts'
import { ChronogramView } from '~/components/chronogram/chronogram-view.tsx'
import { TimeScaleToggle } from '~/components/chronogram/time-scale-toggle.tsx'
import { ClosenessScale, HowToPlay } from '~/components/header/how-to-play.tsx'
import { GuessInput } from '~/components/play/guess-input.tsx'
import {
  ClosestCard,
  LastGuess,
  RefusedGuess,
} from '~/components/play/progress.tsx'
import { SolvedCard } from '~/components/play/solved-card.tsx'
import { PRIMARY_BUTTON_CLASSES } from '~/components/ui/button-classes.ts'
import { AlertIcon, ArrowRightIcon } from '~/components/ui/icons.tsx'
import { PageTitle } from '~/components/ui/page-title.tsx'
import { Sheet } from '~/components/ui/sheet.tsx'
import { loadGame } from '~/game/game.server.ts'
import type { PuzzleView } from '~/game/game.ts'
import { useGuessNames } from '~/player/guess-names.ts'
import { loadPuzzle, saveGuess } from '~/player/load-puzzle.ts'
import type { LoadedPuzzle } from '~/player/load-puzzle.ts'
import { parsePuzzleCookie } from '~/player/puzzle-cookie.ts'
import {
  formatPuzzleDate,
  newestPuzzleNumber,
  parsePuzzleNumber,
  puzzleNumberInTimeZone,
} from '~/puzzle/puzzles.ts'
import type { TimeScale } from '~/puzzle/time-scale.ts'

/**
 * Renders the Puzzle the cookie holds, when it's the one requested: `?puzzle=`
 * or the player's today. Otherwise it returns null, and the browser loads the
 * Puzzle from its storage
 */
export const loader = ({ request }: Route.LoaderArgs): LoadedPuzzle | null => {
  const cookie = parsePuzzleCookie(request.headers.get(`cookie`))
  if (!cookie) {
    return null
  }
  const requested = requestedPuzzle(request, cookie.timeZone)
  if (cookie.puzzle !== requested?.puzzle) {
    return null
  }
  const { saved } = cookie
  return {
    ...requested,
    view: loadGame().viewPuzzle(requested.puzzle, saved.guesses, saved.mode),
    saved,
    refusedName: null,
    timeScale: cookie.timeScale,
  }
}

/**
 * The Puzzle `?puzzle=` asks for, or the player's today when it's missing or
 * later. Null when the time zone is invalid
 */
const requestedPuzzle = (
  request: Request,
  timeZone: string,
): { puzzle: number; isToday: boolean } | null => {
  const now = new Date()
  const localToday = puzzleNumberInTimeZone(now, timeZone)
  if (localToday === null) {
    return null
  }
  // No time zone is ahead of the newest Puzzle
  const today = Math.min(localToday, newestPuzzleNumber(now))
  const requested = parsePuzzleNumber(
    new URL(request.url).searchParams.get(`puzzle`),
  )
  const puzzle = requested !== null && requested <= today ? requested : today
  return { puzzle, isToday: puzzle === today }
}

/**
 * The page holds the player's Guesses, and a solved one the Answer, so no
 * cache may store it
 */
export const headers: Route.HeadersFunction = () => ({
  'cache-control': `no-store`,
})

/**
 * Places the player's Guesses from the browser's storage. `?puzzle=` picks a
 * past Puzzle from the Archive
 */
export const clientLoader = ({ request }: Route.ClientLoaderArgs) =>
  loadPuzzle(parsePuzzleNumber(new URL(request.url).searchParams.get(`puzzle`)))

/** Saves a Guess in the browser, after which the `clientLoader` places it */
export const clientAction = async ({ request }: Route.ClientActionArgs) => {
  const form = await request.formData()
  const puzzle = parsePuzzleNumber(form.get(`puzzle`))
  const ott = Number(form.get(`ott`))
  const name = form.get(`name`)
  if (
    puzzle !== null &&
    Number.isSafeInteger(ott) &&
    typeof name === `string`
  ) {
    saveGuess({ puzzle, isToday: form.get(`isToday`) === `true`, ott, name })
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
        className={`mt-1 data-pending:opacity-70 ${PRIMARY_BUTTON_CLASSES}`}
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
  data: { puzzle, isToday, view, saved, refusedName, timeScale },
}: {
  data: LoadedPuzzle
}) => {
  const fetcher = useFetcher()
  const names = useGuessNames()
  const [scale, setScale] = useState<TimeScale>(timeScale)
  const [isTyping, setIsTyping] = useState(false)
  const isFirstVisit = view.status === `playing` && view.misses.length === 0
  const guessedOtts = useMemo(
    () => new Set(view.misses.map(({ ott }) => ott)),
    [view],
  )

  return (
    <div className='flex min-h-0 flex-1 flex-col gap-2.5'>
      <PuzzleHeading puzzle={puzzle} isToday={isToday} />
      {view.status === `solved` ? (
        <SolvedCard view={view} mode={saved.mode} isToday={isToday} />
      ) : isFirstVisit ? null : (
        <ClosestCard view={view} />
      )}
      {isFirstVisit ? (
        <IntroCard />
      ) : (
        <ChronogramCard
          view={view}
          scale={scale}
          onScaleChange={setScale}
          isTyping={isTyping}
        />
      )}
      {view.status === `solved` ? null : (
        <div className='mt-auto bg-paper pt-1'>
          <GuessInput
            names={names}
            guessedOtts={guessedOtts}
            status={
              <GuessStatus
                view={view}
                refusedName={refusedName}
                isFirstVisit={isFirstVisit}
              />
            }
            onGuess={(ott, name) => {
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

/** The Puzzle's number and date, with a link to today's when it's past */
const PuzzleHeading = ({
  puzzle,
  isToday,
}: {
  puzzle: number
  isToday: boolean
}) => (
  <>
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
  </>
)

/** The Chronogram under its heading and the Time scale toggle */
const ChronogramCard = ({
  view,
  scale,
  onScaleChange,
  isTyping,
}: {
  view: PuzzleView
  scale: TimeScale
  onScaleChange: (scale: TimeScale) => void
  isTyping: boolean
}) => (
  <section
    aria-labelledby='tree-heading'
    className='flex min-h-48 flex-1 flex-col gap-1.5 rounded-2xl border border-line bg-white px-3 py-2.5'
  >
    <div className='flex items-center justify-between'>
      <h2 id='tree-heading' className='text-sm font-semibold'>
        Your phylogeny
      </h2>
      <TimeScaleToggle
        aria-label='Time axis'
        scale={scale}
        onChange={onScaleChange}
      />
    </div>
    <ChronogramView view={view} scale={scale} isTyping={isTyping} />
  </section>
)

/**
 * The line under the guess box: the Refused guess, a hint before the first
 * Guess, or the last Guess
 */
const GuessStatus = ({
  view,
  refusedName,
  isFirstVisit,
}: {
  view: PuzzleView
  refusedName: string | null
  isFirstVisit: boolean
}) =>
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
