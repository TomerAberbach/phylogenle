import { useEffect, useState, useSyncExternalStore } from 'react'
import { Button } from 'react-aria-components'
import { PRIMARY_BUTTON_CLASSES } from '../ui/button-classes.ts'
import { CheckIcon, ExternalLinkIcon, ShareIcon } from '../ui/icons.tsx'
import type { AnswerView, PuzzleView } from '~/game/game.ts'
import type { Mode } from '~/puzzle/mode.ts'
import { formatGuessCount, writeShareText } from '~/puzzle/share.ts'

/** The solved Puzzle's Answer */
type SolvedAnswer = Extract<PuzzleView, { status: `solved` }>[`answer`]

/** Ranks whose scientific names are italicized */
const ITALIC_RANKS = new Set([`genus`, `species`, `subspecies`])

/**
 * The Answer with its photo, links to read more, the Share text, and the time
 * until the next Puzzle on today's
 */
export const SolvedCard = ({
  view,
  mode,
  isToday,
}: {
  view: Extract<PuzzleView, { status: `solved` }>
  mode: Mode
  isToday: boolean
}) => {
  const { answer } = view
  const shareText = writeShareText({
    puzzle: view.puzzle,
    missAges: view.misses.map(({ splitAge }) => splitAge),
    mode,
  })
  return (
    <section
      aria-label='Result'
      className='flex shrink-0 flex-col overflow-hidden rounded-2xl bg-ink text-white'
    >
      <div className='flex items-center gap-3.5 p-3.5'>
        {answer.photo ? (
          <AnswerPhoto name={answer.name} photo={answer.photo} />
        ) : null}
        <div className='flex min-w-0 flex-col gap-0.5'>
          <span className='text-sm text-line'>
            Solved in {formatGuessCount(view.misses.length + 1)}
          </span>
          <h2 className='text-2xl font-bold'>
            <AnswerName answer={answer} />
          </h2>
          <span className='text-sm text-line'>
            <TaxonName answer={answer} />
          </span>
        </div>
      </div>
      <pre className='mx-3.5 rounded-xl bg-white/10 px-3 py-2.5 font-mono text-sm whitespace-pre-wrap'>
        {shareText}
      </pre>
      <div className='flex items-center justify-between gap-3 p-3.5'>
        {isToday ? <NextPuzzleCountdown /> : <span />}
        <ShareButton text={shareText} />
      </div>
    </section>
  )
}

/** The Answer's name, linking to its Wikipedia article when it has one */
const AnswerName = ({ answer }: { answer: SolvedAnswer }) =>
  answer.article ? (
    <a
      href={`https://en.wikipedia.org/wiki/${encodeURIComponent(answer.article)}`}
      aria-label={`${answer.name}, on Wikipedia`}
      className='inline-flex items-center gap-1.5 text-white no-underline'
    >
      {answer.name}
      <span className='opacity-70'>
        <ExternalLinkIcon />
      </span>
    </a>
  ) : (
    answer.name
  )

/** The Answer's scientific name, after its capitalized rank unless it's a clade */
const TaxonName = ({ answer }: { answer: SolvedAnswer }) => (
  <>
    {answer.rank && answer.rank !== `clade`
      ? `${answer.rank.charAt(0).toUpperCase()}${answer.rank.slice(1)} `
      : null}
    {ITALIC_RANKS.has(answer.rank) ? (
      <em>{answer.taxonName}</em>
    ) : (
      answer.taxonName
    )}
  </>
)

/**
 * A Wikimedia Commons photo, linking to its page there, which credits its
 * author and license. A photo of a member names it
 */
const AnswerPhoto = ({
  name,
  photo,
}: {
  name: string
  photo: NonNullable<AnswerView[`photo`]>
}) => (
  <figure className='flex w-24 shrink-0 flex-col gap-1'>
    <img
      src={photo.thumbnailUrl}
      alt={photo.member ? `${photo.member}, one of the ${name}` : name}
      className='size-24 rounded-xl bg-white/10 object-cover'
    />
    <figcaption className='truncate text-center text-2xs'>
      <a
        href={`https://commons.wikimedia.org/wiki/File:${encodeURIComponent(photo.file)}`}
        aria-label='Photo credit and license, on Wikimedia Commons'
        className='text-closeness-2'
      >
        {photo.member ? <em>{photo.member}</em> : `Photo credit`}
      </a>
    </figcaption>
  </figure>
)

/** Notifies a subscriber of the clock once a minute */
const subscribeToMinutes = (onChange: () => void) => {
  const timer = setInterval(onChange, 60_000)
  return () => {
    clearInterval(timer)
  }
}

/** The current minute, so the snapshot holds between ticks */
const readMinute = (): number => Math.floor(Date.now() / 60_000) * 60_000

/**
 * Counts down to midnight in the player's time zone, once a minute. The
 * server renders nothing, since its time zone and clock differ from the
 * browser's
 */
const NextPuzzleCountdown = () => {
  const minute = useSyncExternalStore(
    subscribeToMinutes,
    readMinute,
    () => null,
  )
  if (minute === null) {
    return <span />
  }
  const minutes = minutesUntilMidnight(new Date(minute))
  const hours = Math.floor(minutes / 60)
  return (
    <span className='text-sm text-line'>
      Next puzzle in
      <br />
      <span className='font-mono text-base text-white'>
        {hours > 0 ? `${hours} h ` : ``}
        {minutes % 60} min
      </span>
    </span>
  )
}

/** The minutes from `now` until the next local midnight, rounded up */
const minutesUntilMidnight = (now: Date): number => {
  const midnight = new Date(now)
  midnight.setHours(24, 0, 0, 0)
  return Math.ceil((midnight.getTime() - now.getTime()) / 60_000)
}

/**
 * Opens the system's share sheet where there is one, and otherwise copies the
 * text, saying so
 */
const ShareButton = ({ text }: { text: string }) => {
  const [isCopied, setIsCopied] = useState(false)
  useEffect(() => {
    if (!isCopied) {
      return
    }
    const timer = setTimeout(() => {
      setIsCopied(false)
    }, 2000)
    return () => {
      clearTimeout(timer)
    }
  }, [isCopied])
  const copy = async () => {
    await navigator.clipboard.writeText(text)
    setIsCopied(true)
  }
  const share = async () => {
    // Desktop browsers without a share sheet lack `canShare`
    if (`canShare` in navigator && navigator.canShare({ text })) {
      try {
        await navigator.share({ text })
        return
      } catch (error) {
        // The player closed the share sheet
        if (error instanceof DOMException && error.name === `AbortError`) {
          return
        }
      }
    }
    await copy()
  }
  return (
    <>
      <Button
        onPress={() => {
          void share()
        }}
        className={PRIMARY_BUTTON_CLASSES}
      >
        {isCopied ? <CheckIcon /> : <ShareIcon />}
        {isCopied ? `Copied` : `Share`}
      </Button>
      <output className='pointer-events-none fixed bottom-7 left-1/2 -translate-x-1/2'>
        {isCopied ? (
          <span className='block rounded-xl bg-ink px-4 py-3 text-sm whitespace-nowrap text-white shadow-lg'>
            Copied to clipboard
          </span>
        ) : null}
      </output>
    </>
  )
}
