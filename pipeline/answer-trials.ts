import type { AskClaude } from './sources/claude.ts'

/**
 * Tries whether each Clade is a fair Answer. One side argues that it isn't and
 * one that it is, and then judges read both and vote, each on a question of its
 * own. Returns how many voted against each. Throws when a reply misses a Clade
 */
export const tryAnswers = async (
  subjects: TrialSubject[],
  ask: AskClaude,
): Promise<Map<number, number>> => {
  const [prosecutions, defenses] = await Promise.all([
    argue(PROSECUTION, subjects, ask),
    argue(DEFENSE, subjects, ask),
  ])
  const cases = subjects.map(subject => ({
    ...subject,
    prosecution: prosecutions.get(subject.ott)!,
    defense: defenses.get(subject.ott)!,
  }))
  const ballots = await Promise.all(
    QUESTIONS.map(question => vote(question, cases, ask)),
  )
  return new Map(
    subjects.map(({ ott }) => [
      ott,
      ballots.filter(ballot => ballot.get(ott)).length,
    ]),
  )
}

/**
 * The Clades never tried, renamed since, or that lost and whose aliases have
 * changed since
 */
export const listUntried = <T extends TriedClade & { aliases: string[] }>(
  clades: T[],
  trials: ReadonlyMap<number, AnswerTrial>,
): T[] =>
  clades.filter(clade => {
    const trial = findTrial(clade, trials)
    return (
      trial === undefined ||
      (lostTrial(clade, trials) &&
        new Set(trial.aliases).symmetricDifference(new Set(clade.aliases))
          .size > 0)
    )
  })

/**
 * Whether the Clade lost its Trial: most judges voted against it. One never
 * tried, or renamed since, has no Trial to lose
 */
export const lostTrial = (
  clade: TriedClade,
  trials: ReadonlyMap<number, AnswerTrial>,
): boolean => {
  const trial = findTrial(clade, trials)
  return trial !== undefined && trial.votesAgainst * 2 > QUESTIONS.length
}

/** The Clade's Trial under its Display name */
const findTrial = (
  { ott, displayName }: TriedClade,
  trials: ReadonlyMap<number, AnswerTrial>,
): AnswerTrial | undefined => {
  const trial = trials.get(ott)
  return trial?.name === displayName ? trial : undefined
}

/** One side's case about each Clade, by OTT */
const argue = async (
  instructions: string,
  subjects: TrialSubject[],
  ask: AskClaude,
): Promise<Map<number, string>> => {
  const reply = (await ask(
    `${SETTING} ${instructions}\n\nAnswers:\n${JSON.stringify(subjects)}`,
    replySchema({ case: { type: `string` } }),
  )) as { answers: { ott: number; case: string }[] }
  return requireAll(
    subjects,
    new Map(reply.answers.map(answer => [answer.ott, answer.case])),
  )
}

/** Whether a judge votes against each Clade, by OTT */
const vote = async (
  question: string,
  cases: TrialCase[],
  ask: AskClaude,
): Promise<Map<number, boolean>> => {
  const reply = (await ask(
    `${SETTING} ${JUDGMENT} ${question} isAgainst: true when yes.\n\nAnswers:\n${JSON.stringify(cases)}`,
    replySchema({ isAgainst: { type: `boolean` } }),
  )) as { answers: { ott: number; isAgainst: boolean }[] }
  return requireAll(
    cases,
    new Map(reply.answers.map(answer => [answer.ott, answer.isAgainst])),
  )
}

const requireAll = <T>(
  subjects: TrialSubject[],
  byOtt: Map<number, T>,
): Map<number, T> => {
  const missing = subjects.filter(({ ott }) => !byOtt.has(ott)).length
  if (missing > 0) {
    throw new Error(`The reply misses ${missing} Answers`)
  }
  return byOtt
}

const replySchema = (property: Record<string, object>): object => ({
  type: `object`,
  properties: {
    answers: {
      type: `array`,
      items: {
        type: `object`,
        properties: { ott: { type: `integer` }, ...property },
        required: [`ott`, ...Object.keys(property)],
        additionalProperties: false,
      },
    },
  },
  required: [`answers`],
  additionalProperties: false,
})

/** How a Clade's Trial went, with the names it was tried under */
export type AnswerTrial = {
  /** Its Display name */
  name: string
  aliases: string[]
  votesAgainst: number
}

/** A Clade that may have been tried */
type TriedClade = { ott: number; displayName: string }

/** A Clade to try */
export type TrialSubject = {
  ott: number
  /** Its Display name */
  name: string
  aliases: string[]
}

type TrialCase = TrialSubject & { prosecution: string; defense: string }

const SETTING = `A daily guessing game hides one group or species of living things from typical English-speaking adults who never studied biology. They see which groups it is in and not in, and five hints, and type names until one is right.`

const PROSECUTION = `You are the prosecutor. For each answer, give the strongest true and concrete case, in at most 35 words, that it is a bad answer: that people do not know it, know it by another name, or would only ever say a plainer name, as with "Persian lime" for lime. Do not exaggerate.`

const DEFENSE = `You are the defender. For each answer, give the strongest true and concrete case, in at most 35 words, that it is a fair answer: where ordinary people meet this name, such as food, gardens, pets, news, films, or school. Do not exaggerate.`

const JUDGMENT = `You are an impartial judge. Read both sides, decide on the facts and not on eloquence, and reply for every answer.`

/** What each judge decides */
const QUESTIONS = [
  `Question: would fewer than half of players recognize this name, or an alias, as a real living thing and know roughly what it is?`,
  `Question: would nearly all players only think of a plainer or broader name, so that this exact name or an alias would not come to mind even after good hints?`,
  `Question: after good hints, would fewer than 30 of 100 players manage to type this name or an alias within about 15 guesses?`,
]
