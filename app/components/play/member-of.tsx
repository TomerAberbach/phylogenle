import { CladeName } from '../ui/clade-name.tsx'
import type { NameInSentence } from '~/game/game.ts'

/**
 * What a member of a Clade is, after "is", such as "an owl" or "in the beech
 * family"
 */
export const MemberOf = ({
  name,
  startsLine = false,
}: {
  name: NameInSentence
  /** Whether to capitalize the first word */
  startsLine?: boolean
}) => {
  const { before, noun } = splitMember(name)
  return (
    <>
      {startsLine
        ? `${before.charAt(0).toUpperCase()}${before.slice(1)}`
        : before}
      {` `}
      <LinkedName name={name} text={noun} />
    </>
  )
}

/** A Clade's name in a sentence, which opens its Explanation */
const SentenceName = ({ name }: { name: NameInSentence }) => (
  <LinkedName name={name} text={name.text} />
)

/** A Clade's name in a sentence, after "the" when it's singular */
export const NameWithThe = ({ name }: { name: NameInSentence }) => (
  <>
    {takesThe(name) && `the `}
    <SentenceName name={name} />
  </>
)

/**
 * A Clade's name as a sentence's subject, with its verb, such as "Sharks are"
 * or "The beech family isn't"
 */
export const SubjectWithVerb = ({
  name,
  isNegated = false,
}: {
  name: NameInSentence
  isNegated?: boolean
}) => (
  <>
    {takesThe(name) && `The `}
    <LinkedName name={name} text={takesThe(name) ? name.text : name.title} />
    {name.form === `plural` ? ` are` : ` is`}
    {isNegated && `n’t`}
  </>
)

/**
 * What a subject is in the group it's inside, after its verb, such as
 * "deuterostomes" after "Sharks are", "a deuterostome" after "The lion is", or
 * "a group of plants" after "The beech family is"
 */
export const GroupOf = ({
  subject,
  group,
}: {
  subject: NameInSentence
  group: NameInSentence
}) => {
  const isOneOrganism =
    subject.form === `singular` ||
    subject.form === `mass` ||
    (subject.form === `scientific` && subject.isSpecies)
  if (
    isOneOrganism ||
    group.form === `collective` ||
    group.form === `scientific`
  ) {
    return <MemberOf name={group} />
  }
  if (group.form === `plural`) {
    return (
      <>
        {subject.form !== `plural` && `a group of `}
        <SentenceName name={group} />
      </>
    )
  }
  return (
    <>
      in the <SentenceName name={group} /> group
    </>
  )
}

/** Whether the name follows "the" in a sentence */
const takesThe = ({ form }: NameInSentence): boolean =>
  form === `collective` || form === `singular`

/** The words before the name's noun, after "is", and the noun */
const splitMember = (
  name: NameInSentence,
): { before: string; noun: string } => {
  if (name.member !== null) {
    const [article = ``, ...words] = name.member.split(` `)
    return { before: article, noun: words.join(` `) }
  }
  switch (name.form) {
    case `collective`:
      return { before: `in the`, noun: name.text }
    case `scientific`:
      return { before: `in`, noun: name.text }
    case `singular`:
      return {
        before: /^[aeiou]/iu.test(name.text) ? `an` : `a`,
        noun: name.text,
      }
    case `plural`:
    case `mass`:
      return { before: `one of the`, noun: name.text }
  }
}

/** In italics when it's a scientific name */
const LinkedName = ({ name, text }: { name: NameInSentence; text: string }) => (
  <strong className='text-ink'>
    <CladeName ott={name.ott} title={name.title}>
      {name.form === `scientific` ? <em>{text}</em> : text}
    </CladeName>
  </strong>
)
