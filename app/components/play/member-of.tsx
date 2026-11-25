import { writeWikipediaUrl } from '../ui/wikipedia.ts'
import type { NameInSentence } from '~/game/game.ts'

/**
 * A Clade's name after "is", such as "one of the owls" or "in the beech
 * family"
 */
export const MemberOf = ({
  name,
  startsLine = false,
}: {
  name: NameInSentence
  /** Whether to capitalize the first word */
  startsLine?: boolean
}) => (
  <>
    {startsLine
      ? name.isCollective
        ? `In`
        : `One of`
      : name.isCollective
        ? `in`
        : `one of`}
    {` the `}
    <SentenceName name={name} />
  </>
)

/**
 * A Clade's name in a sentence, in italics when it's a scientific name, and
 * linking to its Wikipedia article when it has one
 */
export const SentenceName = ({ name }: { name: NameInSentence }) => {
  const text = <NameText name={name} />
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

/** A name in a sentence, in italics when it's a scientific name */
export const NameText = ({ name }: { name: NameInSentence }) =>
  name.isScientific ? <em>{name.text}</em> : name.text
