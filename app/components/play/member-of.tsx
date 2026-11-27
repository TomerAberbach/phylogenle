import { CladeName } from '../ui/clade-name.tsx'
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
 * A Clade's name in a sentence, in italics when it's a scientific name, which
 * opens its Explanation
 */
export const SentenceName = ({ name }: { name: NameInSentence }) => (
  <strong>
    <CladeName ott={name.ott} title={name.title}>
      <NameText name={name} />
    </CladeName>
  </strong>
)

/** A name in a sentence, in italics when it's a scientific name */
export const NameText = ({ name }: { name: NameInSentence }) =>
  name.isScientific ? <em>{name.text}</em> : name.text
