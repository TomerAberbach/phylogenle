import { CLOSENESS_CLASSES } from '../ui/closeness-classes.ts'
import { writeWikipediaUrl } from '../ui/wikipedia.ts'
import type { Clue, NameInSentence, PuzzleView, Refusal } from '~/game/game.ts'
import { closenessOf, findClosestMiss } from '~/puzzle/closeness.ts'
import { formatMya } from '~/puzzle/format.ts'

/**
 * Names the closest Miss, which a Refused guess wasn't closer than, and what
 * the Refused guess says about the Answer. Each line truncates, keeping the
 * row two lines tall
 */
export const RefusedGuess = ({
  refusal: { name, clue, rulesOut },
  view,
}: {
  refusal: Refusal
  view: PlayingView
}) => (
  <output className='flex min-w-0 flex-col px-1 text-sm'>
    <span className='truncate'>
      <strong>{name}</strong> isn’t closer than{` `}
      <strong>{findClosestMiss(view.misses).name}</strong>, so it doesn’t count.
    </span>
    <span className='truncate'>
      {clue.kind === `shared` && rulesOut ? (
        <>
          Both are <SentenceName name={clue.clade} />, but the mystery clade
          isn’t one of the <SentenceName name={rulesOut} />.
        </>
      ) : clue.kind === `shared` ? (
        <>
          <strong>{name}</strong> and the mystery clade are both{` `}
          <SentenceName name={clue.clade} />.
        </>
      ) : clue.kind === `one-of` ? (
        <>
          The mystery clade is one of the <SentenceName name={clue.clade} />.
        </>
      ) : rulesOut ? (
        <>
          The mystery clade isn’t one of the <SentenceName name={rulesOut} />.
        </>
      ) : (
        `Try a closer relative.`
      )}
    </span>
  </output>
)

/** The latest Miss, and how it compares with the closest */
export const LastGuess = ({ view }: { view: PlayingView }) => {
  const latest = view.misses.at(-1)!
  const closest = findClosestMiss(view.misses)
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
  const closest = findClosestMiss(view.misses)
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
      <ClueText clue={view.clue} splitAge={closest.splitAge} />
    </section>
  )
}

/** What the closest Miss says about the Answer */
const ClueText = ({ clue, splitAge }: { clue: Clue; splitAge: number }) => {
  switch (clue.kind) {
    case `includes`:
    case `one-of`: {
      const [before, after] = CLUE_SENTENCES[clue.kind]
      return (
        <span className='text-sm'>
          {before} <SentenceName name={clue.clade} />
          {after}
        </span>
      )
    }
    case `shared`:
      return (
        <>
          <span className='text-sm'>
            Both are <SentenceName name={clue.clade} />
            <Examples examples={clue.examples} />.
          </span>
          <AncestorAge splitAge={splitAge} />
        </>
      )
    case `none`:
      return <AncestorAge splitAge={splitAge} />
  }
}

/** The words before and after the Clade's name in each Clue that names a Miss */
const CLUE_SENTENCES: Record<
  `includes` | `one-of`,
  [before: string, after: string]
> = {
  includes: [`The mystery clade includes`, `. Try a bigger group.`],
  'one-of': [`The mystery clade is one of the`, `. Try a smaller group.`],
}

/**
 * Members of the shared Clade, after its name, such as ", which also include
 * bats, bears, and camels"
 */
const Examples = ({ examples }: { examples: NameInSentence[] }) =>
  examples.length > 0 && (
    <>
      , which also include{` `}
      {new Intl.ListFormat(`en`, { type: `conjunction` })
        .formatToParts(examples.map((_, index) => String(index)))
        .map((part, index) =>
          part.type === `element` ? (
            <ExampleName key={index} name={examples[Number(part.value)]!} />
          ) : (
            part.value
          ),
        )}
    </>
  )

/** A member's name in a sentence, in italics when it's a scientific name */
const ExampleName = ({ name }: { name: NameInSentence }) =>
  name.isScientific ? <em>{name.text}</em> : name.text

/** When the closest Miss and the Answer last shared an ancestor */
const AncestorAge = ({ splitAge }: { splitAge: number }) => (
  <span className='text-sm'>
    Common ancestor lived{` `}
    <span className='font-mono font-medium'>{formatMya(splitAge)}</span>
    {` `}
    million years ago.
  </span>
)

/**
 * A Clade's name in a sentence, in italics when it's a scientific name, and
 * linking to its Wikipedia article when it has one
 */
const SentenceName = ({ name }: { name: NameInSentence }) => {
  const text = name.isScientific ? <em>{name.text}</em> : name.text
  return (
    <strong>
      {name.article ? (
        <a
          href={writeWikipediaUrl(name.article)}
          className='rounded-sm text-inherit focus-ring'
        >
          {text}
        </a>
      ) : (
        text
      )}
    </strong>
  )
}

/** A Puzzle with a Miss placed and the Answer still hidden */
type PlayingView = Extract<PuzzleView, { status: `playing` }>
