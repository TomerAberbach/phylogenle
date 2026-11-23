import {
  Button,
  Dialog,
  DialogTrigger,
  Heading,
  Popover,
} from 'react-aria-components'
import { CLOSENESS_CLASSES } from '../ui/closeness-classes.ts'
import { writeWikipediaUrl } from '../ui/wikipedia.ts'
import { BrowseButton } from './browse-list.tsx'
import type {
  Clue,
  NameInSentence,
  PuzzleView,
  RuledOut,
  UncountedGuess,
} from '~/game/game.ts'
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
      <strong>{guess.name}</strong> isn’t closer than{` `}
      <strong>{findClosestCountedMiss(view.misses).name}</strong>, so it’s free.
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
          <strong>{guess.name}</strong> and the mystery clade are both{` `}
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

/**
 * The closest Miss so far, in its Closeness's colors, and the guess count,
 * with the Uncounted guesses it leaves out. Its Clue opens the Browse list,
 * whose names `onGuess` guesses
 */
export const ClosestCard = ({
  view,
  guessedOtts,
  onGuess,
}: {
  view: PlayingView
  guessedOtts: ReadonlySet<number>
  onGuess: (ott: number, name: string) => void
}) => {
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
      <span className='truncate text-xl font-bold'>{closest.name}</span>
      <p className='text-sm'>
        <ClueText clue={view.clue} splitAge={closest.splitAge} />
        {view.browseList && (
          <>
            {` `}
            <BrowseButton
              list={view.browseList}
              guessedOtts={guessedOtts}
              onGuess={onGuess}
            />
          </>
        )}
      </p>
      <AnswerFacts facts={view.answerFacts} />
    </section>
  )
}

/**
 * The newest Answer fact, which the latest counted guess revealed, with the
 * earlier ones a tap away
 */
const AnswerFacts = ({ facts }: { facts: string[] }) =>
  facts.length > 0 && (
    <p className='mt-2 border-t border-current/15 pt-1.5 text-sm'>
      <span className='font-semibold'>Hint {facts.length}:</span>
      {` `}
      {facts.at(-1)}
      {facts.length > 1 && (
        <>
          {` `}
          <DialogTrigger>
            <Button className='font-semibold underline underline-offset-2 focus-ring'>
              All hints
            </Button>
            <Popover
              placement='bottom'
              className='max-w-80 rounded-xl border border-line bg-white p-3 text-sm text-ink shadow-lg'
            >
              <Dialog className='flex flex-col gap-1.5 outline-none'>
                <Heading slot='title' className='font-semibold'>
                  Hints about the mystery clade
                </Heading>
                <ol className='flex list-decimal flex-col gap-1 pl-5'>
                  {facts.map(fact => (
                    <li key={fact}>{fact}</li>
                  ))}
                </ol>
              </Dialog>
            </Popover>
          </DialogTrigger>
        </>
      )}
    </p>
  )

/** The closest of the Misses that count, which every Clue is about */
const findClosestCountedMiss = (misses: PlayingView[`misses`]) =>
  findClosestMiss(misses.filter(({ counts }) => counts))

/** What the closest Miss says about the Answer */
const ClueText = ({ clue, splitAge }: { clue: Clue; splitAge: number }) => {
  switch (clue.kind) {
    case `includes`:
      return (
        <>
          The mystery clade includes{` `}
          {clue.clade.isCollective && `the `}
          <SentenceName name={clue.clade} />. Try a bigger group.
        </>
      )
    case `one-of`:
      return (
        <>
          The mystery clade is <MemberOf name={clue.clade} />
          <Examples
            examples={clue.examples}
            isCollective={clue.clade.isCollective}
            isAlso={false}
          />
          . Try a smaller group.
        </>
      )
    case `shared`:
      return (
        <>
          They split <SplitAge splitAge={splitAge} /> and both are{` `}
          <InGroup name={clue.clade} />
          <Examples
            examples={clue.examples}
            isCollective={clue.clade.isCollective}
            isAlso
          />
          .
          {clue.rulesOut && (
            <>
              {` `}
              <RuledOutText ruledOut={clue.rulesOut} />
            </>
          )}
        </>
      )
    case `none`:
      return (
        <>
          They split <SplitAge splitAge={splitAge} />.
          {clue.rulesOut && (
            <>
              {` `}
              <RuledOutText ruledOut={clue.rulesOut} />
            </>
          )}
        </>
      )
  }
}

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
      <NameText name={guess} />
    </>
  )

/**
 * Members of a Clade, after its name, such as ", which also include bats,
 * bears, and camels", with "includes" after a collective name. Without
 * `isAlso`, for a Clade the Guess itself names, it reads "which include"
 */
const Examples = ({
  examples,
  isCollective,
  isAlso,
}: {
  examples: NameInSentence[]
  isCollective: boolean
  isAlso: boolean
}) =>
  examples.length > 0 && (
    <>
      , which {isAlso && `also `}
      {isCollective ? `includes` : `include`}
      {` `}
      {LIST_FORMAT.formatToParts(examples.map((_, index) => String(index))).map(
        (part, index) =>
          part.type === `element` ? (
            <LinkedName
              key={index}
              name={examples[Number(part.value)]!}
              // Lighter than the group's link, so the list doesn't read as a
              // row of links
              linkClassName='decoration-current/40 decoration-1'
            />
          ) : (
            part.value
          ),
      )}
    </>
  )

const LIST_FORMAT = new Intl.ListFormat(`en`, { type: `conjunction` })

/**
 * A Clade's name after "are", such as "owls" or "in the beech family"
 */
const InGroup = ({ name }: { name: NameInSentence }) => (
  <>
    {name.isCollective && `in the `}
    <SentenceName name={name} />
  </>
)

/**
 * A Clade's name after "is", such as "one of the owls" or "in the beech
 * family"
 */
const MemberOf = ({ name }: { name: NameInSentence }) => (
  <>
    {name.isCollective ? `in the ` : `one of the `}
    <SentenceName name={name} />
  </>
)

/** When the closest Miss and the Answer split, such as "652 Mya" */
const SplitAge = ({ splitAge }: { splitAge: number }) => (
  <span className='whitespace-nowrap'>
    <span className='font-mono font-medium'>{formatMya(splitAge)}</span> Mya
  </span>
)

/**
 * A Clade's name in a sentence, in italics when it's a scientific name, and
 * linking to its Wikipedia article when it has one
 */
const SentenceName = ({ name }: { name: NameInSentence }) => (
  <strong>
    <LinkedName name={name} />
  </strong>
)

/**
 * A name in a sentence, linking to its Wikipedia article when it has one,
 * with `linkClassName` added to the link's classes
 */
const LinkedName = ({
  name,
  linkClassName = ``,
}: {
  name: NameInSentence
  linkClassName?: string
}) => {
  const text = <NameText name={name} />
  return name.article ? (
    <a
      href={writeWikipediaUrl(name.article)}
      className={`rounded-sm text-inherit focus-ring ${linkClassName}`}
    >
      {text}
    </a>
  ) : (
    text
  )
}

/** A name in a sentence, in italics when it's a scientific name */
const NameText = ({ name }: { name: NameInSentence }) =>
  name.isScientific ? <em>{name.text}</em> : name.text

/** A Puzzle with a Miss placed and the Answer still hidden */
type PlayingView = Extract<PuzzleView, { status: `playing` }>
