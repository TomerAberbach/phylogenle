import { CLOSENESS_CLASSES } from '../ui/closeness-classes.ts'
import type { PuzzleView } from '~/game/game.ts'
import { closenessOf } from '~/puzzle/closeness.ts'
import { formatMya } from '~/puzzle/format.ts'

/** Names the closest Miss, which a Refused guess wasn't closer than */
export const RefusedGuess = ({
  name,
  view,
}: {
  name: string
  view: PlayingView
}) => (
  <output className='px-1 text-sm'>
    <strong>{name}</strong> isn’t closer than{` `}
    <strong>{closestMiss(view).name}</strong>, so it doesn’t count.
    <br />
    Try a closer relative.
  </output>
)

/** The latest Miss, and how it compares with the closest */
export const LastGuess = ({ view }: { view: PlayingView }) => {
  const latest = view.misses.at(-1)!
  const closest = closestMiss(view)
  const note = latest.isInsideAnswer
    ? `inside the mystery clade`
    : latest === closest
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

/** The closest Miss so far, in its Closeness's colors, and the guess count */
export const ClosestCard = ({ view }: { view: PlayingView }) => {
  const closest = closestMiss(view)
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
      {closest.isInsideAnswer ? (
        <span className='text-sm'>
          The mystery clade contains <strong>{closest.name}</strong>. Try a
          bigger group.
        </span>
      ) : (
        <span className='text-sm'>
          Common ancestor lived{` `}
          <span className='font-mono font-medium'>
            {formatMya(closest.splitAge)}
          </span>
          {` `}
          million years ago.
        </span>
      )}
    </section>
  )
}

/** The Miss with the youngest Split age, the earliest of any tie */
const closestMiss = (view: PlayingView): Miss =>
  view.misses.reduce((best, miss) =>
    miss.splitAge < best.splitAge ? miss : best,
  )

/** A placed Miss */
type Miss = PlayingView[`misses`][number]

/** A Puzzle with a Miss placed and the Answer still hidden */
type PlayingView = Extract<PuzzleView, { status: `playing` }>
