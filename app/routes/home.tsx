import { useMemo, useState } from 'react'
import { Button, DialogTrigger, Link } from 'react-aria-components'
import { href, useFetcher, useRevalidator, useSearchParams } from 'react-router'
import type { Route } from './+types/home.ts'
import { ChronogramView } from '~/components/chronogram/chronogram-view.tsx'
import { TimeScaleToggle } from '~/components/chronogram/time-scale-toggle.tsx'
import { HowToPlay } from '~/components/header/how-to-play.tsx'
import { GuessInput } from '~/components/play/guess-input.tsx'
import {
  ClosestCard,
  LastGuess,
  UncountedGuessNote,
} from '~/components/play/progress.tsx'
import { SolvedCard } from '~/components/play/solved-card.tsx'
import { PRIMARY_BUTTON_CLASSES } from '~/components/ui/button-classes.ts'
import { ClosenessScale } from '~/components/ui/closeness-scale.tsx'
import { AlertIcon, ArrowRightIcon } from '~/components/ui/icons.tsx'
import { PageMeta } from '~/components/ui/page-meta.tsx'
import { PageTitle } from '~/components/ui/page-title.tsx'
import { Sheet } from '~/components/ui/sheet.tsx'
import { viewServedPuzzle } from '~/game/game.server.ts'
import type { PuzzleView } from '~/game/game.ts'
import { useGuessNames } from '~/player/guess-names.ts'
import { loadPuzzle, saveGuess } from '~/player/load-puzzle.ts'
import type { LoadedPuzzle } from '~/player/load-puzzle.ts'
import { findSavedPuzzle, parsePuzzleCookie } from '~/player/puzzle-cookie.ts'
import { lockedModeOf } from '~/player/saved-puzzles.ts'
import { DEFAULT_SETTINGS } from '~/player/settings.ts'
import { readTimeZoneCookie } from '~/player/time-zone-cookie.ts'
import {
  choosePuzzle,
  formatPuzzleDate,
  parsePuzzleNumber,
  puzzleNumberInTimeZone,
  toMinute,
} from '~/puzzle/puzzles.ts'
import type { PuzzleNumber } from '~/puzzle/puzzles.ts'
import type { TimeScale } from '~/puzzle/time-scale.ts'
import { SITE_NAME } from '~/site.ts'

/**
 * Renders the requested Puzzle, `?puzzle=` or the player's today, with the
 * Guesses the cookie holds. Without the cookie, today has no Guesses. Returns
 * null for a Puzzle only the browser's storage has, and the browser loads it
 */
export const loader = async ({
  request,
}: Route.LoaderArgs): Promise<LoadedPuzzle | null> => {
  const header = request.headers.get(`cookie`)
  const cookie = await parsePuzzleCookie(header)
  const timeZone = readTimeZoneCookie(header)
  const requested = requestedPuzzle(request, timeZone)
  const saved = findSavedPuzzle(cookie, requested.puzzle)
  if (!saved) {
    return null
  }
  // A Puzzle with no Guess places none in either mode
  const mode = lockedModeOf(saved) ?? `default`
  const view = viewServedPuzzle(requested.puzzle, saved.guesses, mode)
  if (!view) {
    return null
  }
  return {
    ...requested,
    view,
    saved,
    timeScale: cookie?.timeScale ?? DEFAULT_SETTINGS.timeScale,
    clock: { timeZone, renderedAt: toMinute(Date.now()) },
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
 * Places the player's Guesses from the browser's storage. `?puzzle=` picks a
 * past Puzzle from the Archive. It also runs once the server's render
 * hydrates, so a render from a stale or missing cookie corrects itself, and it
 * writes the cookie for the next render
 */
export const clientLoader = ({ request }: Route.ClientLoaderArgs) =>
  loadPuzzle(parsePuzzleNumber(new URL(request.url).searchParams.get(`puzzle`)))
clientLoader.hydrate = true as const

/** Saves a Guess in the browser, after which the `clientLoader` places it */
export const clientAction = async ({ request }: Route.ClientActionArgs) => {
  const form = await request.formData()
  const puzzle = parsePuzzleNumber(form.get(`puzzle`))
  const ott = Number(form.get(`ott`))
  if (puzzle !== null && Number.isSafeInteger(ott) && ott > 0) {
    saveGuess({ puzzle, isToday: form.get(`isToday`) === `true`, ott })
  }
  return null
}

/**
 * Shapes where the date, the closest relative, and the tree will be. Not
 * exported as `HydrateFallback`, which would replace the server's render
 */
const LoadingPuzzle = () => (
  <div aria-busy className='flex flex-col gap-3 pt-1.5'>
    <div className='h-4.5 w-44 rounded-md bg-era-alt' />
    <div className='h-23 rounded-2xl bg-era' />
    <div className='h-75 rounded-2xl bg-era' />
    <p className='mt-1 text-center text-sm text-muted'>Growing the tree…</p>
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

const Home = ({ loaderData }: Route.ComponentProps) => (
  <>
    <HomeMeta loaded={loaderData} />
    {/* The server rendered nothing for a Puzzle only the browser's storage has */}
    {loaderData === null ? (
      <LoadingPuzzle />
    ) : (
      <Puzzle key={loaderData.puzzle} data={loaderData} />
    )}
  </>
)
export default Home

/**
 * The tab title and the page's meta tags. Only the page without `?puzzle=` is
 * for search results, since the rest differ from it by little more than a
 * number
 */
const HomeMeta = ({ loaded }: { loaded: LoadedPuzzle | null }) => {
  const [searchParams] = useSearchParams()
  // A page the server leaves to the browser is a past Puzzle's
  const pastPuzzle = loaded?.isToday
    ? null
    : (loaded?.puzzle ?? parsePuzzleNumber(searchParams.get(`puzzle`)))
  const title =
    pastPuzzle === null
      ? `${SITE_NAME}: a daily tree of life guessing game`
      : `${SITE_NAME} #${pastPuzzle}`
  return (
    <>
      <title>{title}</title>
      <PageMeta
        title={title}
        description='Find each day’s mystery clade on the tree of life. Every guess joins the tree where it split from the answer, so guess closer and closer relatives.'
        path={searchParams.has(`puzzle`) ? null : href(`/`)}
      />
    </>
  )
}

const Puzzle = ({
  data: { puzzle, isToday, view, timeScale, clock },
}: {
  data: LoadedPuzzle
}) => {
  const fetcher = useFetcher()
  // The Guess on its way to the server, which the last load's status would
  // otherwise stand in for
  const submittedName = fetcher.formData?.get(`name`)
  const pendingName =
    fetcher.state !== `idle` && typeof submittedName === `string`
      ? submittedName
      : null
  const guessNames = useGuessNames()
  const [scale, setScale] = useState<TimeScale>(timeScale)
  // Follows the setting when a load brings a new one, such as the browser's
  // after a first render without the cookie
  const [loadedScale, setLoadedScale] = useState(timeScale)
  if (timeScale !== loadedScale) {
    setLoadedScale(timeScale)
    setScale(timeScale)
  }
  const guessedOtts = useMemo(
    () => new Set(view.misses.map(({ ott }) => ott)),
    [view],
  )

  return (
    <div className='flex min-h-0 flex-1 flex-col gap-2.5'>
      <PuzzleHeading puzzle={puzzle} isToday={isToday} />
      {view.status === `solved` ? (
        <SolvedCard
          puzzle={puzzle}
          view={view}
          isToday={isToday}
          clock={clock}
        />
      ) : view.status === `new` ? null : (
        <ClosestCard view={view} />
      )}
      {view.status === `new` ? (
        <IntroCard isToday={isToday} />
      ) : (
        <ChronogramCard view={view} scale={scale} onScaleChange={setScale} />
      )}
      {view.status === `solved` ? null : (
        <div className='mt-auto bg-paper pt-1'>
          <GuessInput
            guessNames={guessNames}
            guessedOtts={guessedOtts}
            ideas={view.status === `playing` ? view.guessIdeas : null}
            status={
              pendingName === null ? (
                <GuessStatus view={view} />
              ) : (
                <PendingGuess name={pendingName} />
              )
            }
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

/** The Puzzle's number and date, with a link to today's when it's past */
const PuzzleHeading = ({
  puzzle,
  isToday,
}: {
  puzzle: number
  isToday: boolean
}) => (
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
)

/** The Chronogram under its heading and the Time scale toggle */
const ChronogramCard = ({
  view,
  scale,
  onScaleChange,
}: {
  view: PuzzleView
  scale: TimeScale
  onScaleChange: (scale: TimeScale) => void
}) => (
  <section
    aria-labelledby='tree-heading'
    className='flex flex-1 flex-col gap-1.5 rounded-2xl border border-line bg-white px-3 py-2.5'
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
    <ChronogramView view={view} scale={scale} />
  </section>
)

/** The Guess being placed, until the server answers */
const PendingGuess = ({ name }: { name: string }) => (
  <output className='px-1 text-sm text-muted'>
    Placing <strong className='text-ink'>{name}</strong>…
  </output>
)

/**
 * The line under the guess box: a hint before the first Guess, the last
 * Guess, or how an Uncounted last Guess relates to the Answer
 */
const GuessStatus = ({
  view,
}: {
  view: Exclude<PuzzleView, { status: `solved` }>
}) =>
  view.status === `new` ? (
    <p className='px-1 text-sm text-muted'>
      Matching names show up here as you type.
    </p>
  ) : view.uncountedGuess === null ? (
    <LastGuess view={view} />
  ) : (
    <UncountedGuessNote guess={view.uncountedGuess} view={view} />
  )

/** What the game is, in place of the empty tree before the first Guess */
const IntroCard = ({ isToday }: { isToday: boolean }) => (
  <section
    aria-labelledby='intro-heading'
    className='flex flex-col gap-3.5 rounded-2xl border border-line bg-white px-4 pt-4.5 pb-4'
  >
    <h2 id='intro-heading' className='text-2xl font-bold'>
      Find {isToday ? `today’s` : `the`} mystery clade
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
      <Button className='self-start text-sm font-semibold text-accent underline underline-offset-2 focus-ring'>
        How to play
      </Button>
      <Sheet title='How to play'>
        <HowToPlay />
      </Sheet>
    </DialogTrigger>
  </section>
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

/**
 * The Puzzle `?puzzle=` asks for, or the player's today when it's missing or
 * later
 */
const requestedPuzzle = (
  request: Request,
  timeZone: string,
): { puzzle: PuzzleNumber; isToday: boolean } => {
  const today = puzzleNumberInTimeZone(new Date(), timeZone)
  const requested = parsePuzzleNumber(
    new URL(request.url).searchParams.get(`puzzle`),
  )
  const puzzle = choosePuzzle(requested, today)
  return { puzzle, isToday: puzzle === today }
}
