import type { AskClaude } from './sources/claude.ts'

/**
 * Tries whether each Clade is a fair Answer. One side argues that it isn't and
 * one that it is, and then judges read both and vote, each on a question of its
 * own. Other judges vote on whether a plainer name would feel right. Returns the
 * votes on each. Throws when a reply misses a Clade
 */
export const tryAnswers = async (
  subjects: TrialSubject[],
  ask: AskClaude,
): Promise<Map<number, TrialVotes>> => {
  const [prosecutions, defenses, plainerNameBallots] = await Promise.all([
    argue(PROSECUTION, subjects, ask),
    argue(DEFENSE, subjects, ask),
    Promise.all(
      Array.from({ length: PLAINER_NAME_JUDGES }, () =>
        vote(PLAINER_NAME, subjects, ask),
      ),
    ),
  ])
  const cases = subjects.map(subject => ({
    ...subject,
    prosecution: prosecutions.get(subject.ott)!,
    defense: defenses.get(subject.ott)!,
  }))
  const ballots = await Promise.all(
    QUESTIONS.map(question => vote(`${JUDGMENT} ${question}`, cases, ask)),
  )
  return new Map(
    subjects.map(({ ott }) => [
      ott,
      {
        votesAgainst: countVotes(ballots, ott),
        votesForPlainerName: countVotes(plainerNameBallots, ott),
      },
    ]),
  )
}

const countVotes = (ballots: Map<number, boolean>[], ott: number): number =>
  ballots.filter(ballot => ballot.get(ott)).length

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
 * Whether the Clade lost its Trial: most judges voted against it, or that a
 * plainer name would feel right. One never tried, or renamed since, has no Trial
 * to lose
 */
export const lostTrial = (
  clade: TriedClade,
  trials: ReadonlyMap<number, AnswerTrial>,
): boolean => {
  const trial = findTrial(clade, trials)
  return (
    trial !== undefined &&
    (trial.votesAgainst * 2 > QUESTIONS.length ||
      trial.votesForPlainerName * 2 > PLAINER_NAME_JUDGES)
  )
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

/** Whether a judge votes yes on each Clade, by OTT */
const vote = async (
  instructions: string,
  subjects: TrialSubject[],
  ask: AskClaude,
): Promise<Map<number, boolean>> => {
  const reply = (await ask(
    `${SETTING} ${instructions} Reply for every answer. isYes: true when yes.\n\nAnswers:\n${JSON.stringify(subjects)}`,
    replySchema({ isYes: { type: `boolean` } }),
  )) as { answers: { ott: number; isYes: boolean }[] }
  return requireAll(
    subjects,
    new Map(reply.answers.map(answer => [answer.ott, answer.isYes])),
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
export type AnswerTrial = TrialVotes & {
  /** Its Display name */
  name: string
  aliases: string[]
}

/** How the judges voted on a Clade */
type TrialVotes = {
  votesAgainst: number
  /**
   * The votes that a player who typed a plainer name, such as "iguana" for
   * "Green iguana", would feel cheated to be told it's wrong
   */
  votesForPlainerName: number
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

const SETTING = `A daily guessing game hides one group or species of living things from typical English-speaking adults who never studied biology. They see which groups it is in and not in, and five hints, and type names until one is right.`

const PROSECUTION = `You are the prosecutor. For each answer, give the strongest true and concrete case, in at most 35 words, that it is a bad answer: that people do not know it, know it by another name, or would only ever say a plainer name, as with "Persian lime" for lime. Do not exaggerate.`

const DEFENSE = `You are the defender. For each answer, give the strongest true and concrete case, in at most 35 words, that it is a fair answer: where ordinary people meet this name, such as food, gardens, pets, news, films, or school. Do not exaggerate.`

const JUDGMENT = `You are an impartial judge. Read both sides, and decide on the facts and not on eloquence.`

/** What each judge decides */
const QUESTIONS = [
  `Question: would fewer than half of players recognize this name, or an alias, as a real living thing and know roughly what it is?`,
  `Question: would nearly all players only think of a plainer or broader name, so that this exact name or an alias would not come to mind even after good hints?`,
  `Question: after good hints, would fewer than 30 of 100 players manage to type this name or an alias within about 15 guesses?`,
]

/** How many judges vote on {@link PLAINER_NAME} */
const PLAINER_NAME_JUDGES = 3

const PLAINER_NAME = `Only the answer's name or one of its aliases, singular or plural, wins. A player who types a plainer name, such as the name without its first word, is told it's wrong, though close.

Question: would that player feel cheated, because in everyday speech the plainer name already means this thing? "Green iguana" cheats: people picture one when they say "iguana" and don't tell kinds of iguana apart. So does "Persian lime", which is what people call a lime. "Red panda" doesn't: it's a different animal from a panda. "Polar bear" doesn't: everyone knows it as a kind of bear of its own. When ordinary people don't tell this kind apart from others under the plainer name, the answer is yes, even if they've heard the full name. It's no when they think of it as its own thing and would expect to have to name it fully, when the plainer name is one of the aliases, and when no plainer name is in use.`
