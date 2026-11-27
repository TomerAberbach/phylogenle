import type { ReactNode } from 'react'
import {
  Button,
  Dialog,
  DialogTrigger,
  Heading,
  Popover,
} from 'react-aria-components'
import { CladeName } from '../ui/clade-name.tsx'
import { CLOSENESS_CLASSES } from '../ui/closeness-classes.ts'
import { CheckIcon, CloseIcon, LightbulbIcon } from '../ui/icons.tsx'
import { POPOVER_CLASSES } from '../ui/popover-classes.ts'
import { MemberOf, NameText, SentenceName } from './member-of.tsx'
import type {
  NameInSentence,
  PuzzleView,
  RuledOut,
  UncountedGuess,
} from '~/game/game.ts'
import { FACTS_PER_ANSWER, findNextFactGuess } from '~/puzzle/answer-facts.ts'
import { closenessOf, findClosestMiss } from '~/puzzle/closeness.ts'
import { formatMya } from '~/puzzle/format.ts'

/**
 * Names the closest Miss, which an Uncounted guess wasn't closer than, and
 * what the Uncounted guess says about the Answer. The lines wrap, so nothing
 * is cut off
 */
export const UncountedGuessNote = ({
  guess,
  view,
}: {
  guess: UncountedGuess
  view: PlayingView
}) => (
  <output className='flex min-w-0 flex-col px-1 text-sm text-pretty'>
    <span>
      <MissName miss={guess} /> isn’t closer than{` `}
      <MissName miss={findClosestCountedMiss(view.misses)} />, so it’s free.
    </span>
    <span>
      <UncountedGuessClue guess={guess} />
    </span>
  </output>
)

/** What an Uncounted guess says about the Answer */
const UncountedGuessClue = ({ guess }: { guess: UncountedGuess }) => {
  switch (guess.kind) {
    case `one-of`:
      return (
        <>
          The mystery clade is <MemberOf name={guess.clade} />.
        </>
      )
    case `shared`:
      return guess.rulesOut ? (
        <>
          The mystery clade is <MemberOf name={guess.clade} />, but not{` `}
          <MemberOf name={guess.rulesOut.clade} />
          <GuessInRuledOut ruledOut={guess.rulesOut} />.
        </>
      ) : (
        <>
          <MissName miss={guess} /> and the mystery clade are both{` `}
          <InGroup name={guess.clade} />.
        </>
      )
    case `none`:
      return guess.rulesOut ? (
        <RuledOutText ruledOut={guess.rulesOut} />
      ) : (
        `Try a closer relative.`
      )
  }
}

/** The latest Miss, and how it compares with the closest */
export const LastGuess = ({ view }: { view: PlayingView }) => {
  const latest = view.misses.at(-1)!
  const closest = findClosestCountedMiss(view.misses)
  const note = latest.isInsideAnswer ? (
    `inside the mystery clade`
  ) : latest === closest ? (
    `your closest yet`
  ) : latest.splitAge === closest.splitAge ? (
    <>
      as close as <MissName miss={closest} />
    </>
  ) : (
    <>
      <MissName miss={closest} /> is still closest
    </>
  )
  return (
    <output className='flex items-center gap-2 px-1 text-sm whitespace-nowrap text-muted'>
      <span
        aria-hidden
        className={`size-3.5 shrink-0 rounded ${CLOSENESS_CLASSES[closenessOf(latest.splitAge)]}`}
      />
      <span className='truncate'>
        <span className='text-ink'>
          <MissName miss={latest} />
        </span>
        {` · `}
        <span className='font-mono'>{formatMya(latest.splitAge)}</span> Mya
        {` · `}
        {note}
      </span>
    </output>
  )
}

/**
 * The closest Miss so far, in its Closeness's colors, and the guess count,
 * with the Uncounted guesses it leaves out
 */
export const ClosestCard = ({ view }: { view: PlayingView }) => {
  const closest = findClosestCountedMiss(view.misses)
  const guessCount = view.misses.filter(({ counts }) => counts).length
  const uncountedCount = view.misses.length - guessCount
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
          {uncountedCount > 0 && (
            <>
              {` · `}
              <span className='font-mono text-sm font-medium'>
                {uncountedCount}
              </span>
              {` free`}
            </>
          )}
        </span>
      </div>
      <span className='flex items-baseline gap-2'>
        <span className='truncate text-xl font-bold'>
          <CladeName ott={closest.ott} title={closest.name}>
            {closest.name}
          </CladeName>
        </span>
        {(view.clue.kind === `shared` || view.clue.kind === `none`) && (
          <SplitAge splitAge={closest.splitAge} />
        )}
      </span>
      <MysteryPanel view={view} />
    </section>
  )
}

/**
 * What the player knows about the Answer, in a box that looks like the
 * Answer's in the Chronogram
 */
const MysteryPanel = ({
  view: { clue, answerFacts },
}: {
  view: PlayingView
}) => {
  const rulesOut = `rulesOut` in clue ? clue.rulesOut : null
  if (clue.kind === `none` && !rulesOut && answerFacts.length === 0) {
    return null
  }
  return (
    <div className='mt-1.5 flex flex-col gap-1 rounded-xl border-2 border-dashed border-accent bg-accent-soft px-3 py-2 text-sm text-ink'>
      <span className='font-semibold text-accent'>? Mystery clade</span>
      {clue.kind !== `none` && (
        <PanelLine icon={<CheckIcon />}>
          {clue.kind === `includes` ? (
            <>
              Includes {clue.clade.isCollective && `the `}
              <SentenceName name={clue.clade} />. Try a bigger group.
            </>
          ) : (
            <>
              <MemberOf name={clue.clade} startsLine />
              {clue.kind === `one-of` && `. Try a smaller group.`}
            </>
          )}
        </PanelLine>
      )}
      {rulesOut && (
        <PanelLine icon={<CloseIcon />}>
          Not <MemberOf name={rulesOut.clade} />
          <GuessInRuledOut ruledOut={rulesOut} />
        </PanelLine>
      )}
      {answerFacts.length > 0 && (
        <PanelLine icon={<LightbulbIcon />}>
          <AnswerFacts facts={answerFacts} />
        </PanelLine>
      )}
    </div>
  )
}

/** A line of the panel about the Answer, after its icon */
const PanelLine = ({
  icon,
  children,
}: {
  icon: ReactNode
  children: ReactNode
}) => (
  <div className='flex gap-2'>
    <span aria-hidden className='flex h-5 w-4 shrink-0 items-center *:size-4'>
      {icon}
    </span>
    <p className='min-w-0'>{children}</p>
  </div>
)

/**
 * The newest Answer fact. Its number opens all those revealed, and the counted
 * guess that reveals the next
 */
const AnswerFacts = ({ facts }: { facts: string[] }) => {
  const nextGuess = findNextFactGuess(facts.length)
  const number = `Hint ${facts.length} of ${FACTS_PER_ANSWER}`
  return (
    <>
      <span className='font-semibold'>
        <DialogTrigger>
          <Button
            aria-label={`${number}, show all hints`}
            className='rounded-sm underline underline-offset-2 focus-ring'
          >
            {number}
          </Button>
          <Popover placement='bottom' className={`max-w-80 ${POPOVER_CLASSES}`}>
            <Dialog className='flex flex-col gap-1.5 outline-none'>
              <Heading slot='title' className='font-semibold'>
                Hints about the mystery clade
              </Heading>
              <ol className='flex list-decimal flex-col gap-1 pl-5'>
                {facts.map(fact => (
                  <li key={fact}>{fact}</li>
                ))}
              </ol>
              {nextGuess !== null && (
                <p className='text-muted'>Next hint after guess {nextGuess}</p>
              )}
            </Dialog>
          </Popover>
        </DialogTrigger>
        :
      </span>
      {` `}
      {facts.at(-1)}
    </>
  )
}

/** The closest of the Misses that count, which every Clue is about */
const findClosestCountedMiss = (misses: PlayingView[`misses`]) =>
  findClosestMiss(misses.filter(({ counts }) => counts))

/** The sentence that says the Answer is outside a group a guess rules out */
const RuledOutText = ({ ruledOut }: { ruledOut: RuledOut }) => (
  <>
    The mystery clade isn’t <MemberOf name={ruledOut.clade} />
    <GuessInRuledOut ruledOut={ruledOut} />.
  </>
)

/**
 * The Guess a ruled-out group holds, after the group's name, such as ", which
 * include birds", so the player sees why the group came up
 */
const GuessInRuledOut = ({
  ruledOut: { clade, guess },
}: {
  ruledOut: RuledOut
}) =>
  guess && (
    <>
      , which {clade.isCollective ? `includes` : `include`}
      {` `}
      <CladeName ott={guess.ott} title={guess.title}>
        <NameText name={guess} />
      </CladeName>
    </>
  )

/**
 * A Clade's name after "are", such as "owls" or "in the beech family"
 */
const InGroup = ({ name }: { name: NameInSentence }) => (
  <>
    {name.isCollective && `in the `}
    <SentenceName name={name} />
  </>
)

/** A guessed Clade's name, which opens its Explanation */
const MissName = ({
  miss: { ott, name },
}: {
  miss: { ott: number; name: string }
}) => (
  <strong>
    <CladeName ott={ott} title={name}>
      {name}
    </CladeName>
  </strong>
)

/** When the closest Miss and the Answer split, such as "split 652 Mya" */
const SplitAge = ({ splitAge }: { splitAge: number }) => (
  <span className='text-sm whitespace-nowrap'>
    split <span className='font-mono font-medium'>{formatMya(splitAge)}</span>
    {` `}
    Mya
  </span>
)

/** A Puzzle with a Miss placed and the Answer still hidden */
type PlayingView = Extract<PuzzleView, { status: `playing` }>
