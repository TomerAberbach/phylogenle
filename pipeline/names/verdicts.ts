import type { Candidate } from './candidates.ts'

/**
 * Asks the reviewer for Verdicts on a batch of Candidates, and returns one per
 * Candidate. Throws when the reply misses a Candidate or accepts one with an
 * empty displayName
 */
export const reviewCandidates = async (
  candidates: Candidate[],
  review: Reviewer,
): Promise<Verdict[]> => {
  const prompt = `${VERDICT_INSTRUCTIONS}\n\nEntries:\n${JSON.stringify(candidates.map(describeCandidate), null, 1)}`
  const reply = (await review(prompt, replySchema(`verdicts`))) as {
    verdicts: ReplyVerdict[]
  }
  const verdictsByOtt = new Map(
    reply.verdicts.map(verdict => [verdict.ott, verdict]),
  )
  return candidates.map(candidate => {
    const verdict = verdictsByOtt.get(candidate.ott)
    if (!verdict) {
      throw new Error(`The reply has no verdict for OTT ${candidate.ott}`)
    }
    return toVerdict(candidate, verdict, { audited: false })
  })
}

/** The JSON schema of a reply that lists ReplyVerdicts under `key` */
export const replySchema = (key: string): object => ({
  type: `object`,
  properties: {
    [key]: {
      type: `array`,
      items: {
        type: `object`,
        properties: {
          ott: { type: `integer` },
          accept: { type: `boolean` },
          displayName: { type: `string` },
          aliases: { type: `array`, items: { type: `string` } },
          answer: { type: `boolean` },
          reason: { type: `string` },
        },
        required: [
          `ott`,
          `accept`,
          `displayName`,
          `aliases`,
          `answer`,
          `reason`,
        ],
        additionalProperties: false,
      },
    },
  },
  required: [key],
  additionalProperties: false,
})

/**
 * The Verdict a reply gives on the Candidate with `judged`'s names. Throws when
 * the reply accepts with an empty displayName, so a retry asks again
 */
export const toVerdict = (
  { ott, taxonName, names }: Pick<Verdict, `ott` | `taxonName` | `names`>,
  reply: ReplyVerdict,
  { audited }: { audited: boolean },
): Verdict => {
  const { reason } = reply
  if (!reply.accept) {
    return { ott, taxonName, names, reason, accept: false }
  }
  const displayName = reply.displayName.trim()
  if (!displayName) {
    throw new Error(`The reply accepts OTT ${ott} with no displayName`)
  }
  return {
    ott,
    taxonName,
    names,
    reason,
    accept: true,
    displayName,
    aliases: reply.aliases,
    answer: reply.answer,
    audited,
  }
}

/** Whether a Verdict's Display name is its scientific name */
export const isScientificDisplayName = ({
  displayName,
  taxonName,
}: Pick<AcceptedVerdict, `displayName` | `taxonName`>): boolean =>
  displayName === taxonName

const VERDICT_INSTRUCTIONS = `You review entries for a daily guessing game about the tree of life. Players type the English name of a clade, and the game places it on a time-scaled tree. Each entry is a node of the Open Tree of Life with the English names Wikidata and Wikipedia give it, and examples of the best-known organisms or groups inside it. Check that a name fits all of them.

For each entry, decide:

- accept: true if a name covers exactly this clade: every member of it, and nothing outside it. The name may be an everyday English name, such as "owls", a technical English name, such as "squamates" or "amniotes", or the scientific name, which always covers the clade it names. Leave out names that don't cover it exactly, and reject only when no name does. A name doesn't cover the clade when:
  - it names a paraphyletic or polyphyletic group, such as "lizards" (excludes snakes), "fish", "reptiles" (excludes birds), "monkeys", "vultures", "algae", "worms", or "shrimp"
  - it belongs to a different node, such as "cat" on a genus when it means the domestic cat species, or "robin" on a species when sharedNames shows it's ambiguous and this isn't the usual meaning
  - an example falls outside the group the name means, such as a rose under "Superasterids", since this tree's topology can make a node hold more than its name's group
  Also reject a hybrid, a breed, or a wild subspecies, variety, or form. Accept a domesticated form with a familiar name, such as "Dog", "Horse", "Chicken", or "Pig", since players know it as its own kind
- displayName: the name players see. Prefer an everyday English name, even one in wide use but missing from the list, such as "Cats" for Felidae. Without one, use a technical English name, and without that, the scientific name. Write English names in sentence case, in the plural for a group ("Owls", "Squamates", "Flowering plants") and the singular for a species ("Snowy owl", "Lion"). Empty when rejected
- aliases: other names a player might type for exactly this clade, such as Strigiformes' "owl" and "owls". Include the scientific name and technical English names. Leave out names that also mean another clade
- answer: true only if displayName is an everyday name a typical adult would recognize and could plausibly guess, such as "Owls", "Sharks", "Mushrooms", "Lion", or "Roses". False for technical and scientific names, for most species, and for groups only specialists know
- reason: one short sentence

Reply with one verdict per entry, in any order, identified by ott.`

const describeCandidate = (candidate: Candidate) => ({
  ott: candidate.ott,
  taxonName: candidate.taxonName,
  rank: candidate.rank || `unranked`,
  names: candidate.names,
  species: candidate.species,
  ageMya: Math.round(candidate.age * 10) / 10,
  lineage: candidate.lineage,
  sharedNames: candidate.sharedNames,
  examples: candidate.examples,
  wikipedia: candidate.article,
  wikimediaSites: candidate.sitelinks,
})

/** Sends a prompt with a JSON schema for the reply, and returns the reply */
export type Reviewer = (prompt: string, schema: object) => Promise<unknown>

/**
 * A Verdict as the reviewer replies with it, with every field whether or not
 * it accepts
 */
export type ReplyVerdict = {
  ott: number
  accept: boolean
  displayName: string
  aliases: string[]
  answer: boolean
  reason: string
}

export type AcceptedVerdict = Extract<Verdict, { accept: true }>

/**
 * The judgment on a Candidate, which data/verdicts.json records for review.
 * It accepts the Candidate when an English common name covers exactly its
 * clade, so players can guess it
 */
export type Verdict = {
  ott: number
  taxonName: string
  /**
   * The Candidate's names when it was reviewed, so a change to them calls for
   * another review
   */
  names: string[]
  reason: string
} & (
  | {
      accept: true
      /** The name players see, such as `Owls` */
      displayName: string
      /** Other names players may type for it */
      aliases: string[]
      /** Whether it's well known enough to be a Puzzle's Answer */
      answer: boolean
      /**
       * Whether an audit of the accepted names has checked it since its review
       */
      audited: boolean
    }
  | { accept: false }
)
