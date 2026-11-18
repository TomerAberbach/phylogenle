import type { Candidate } from './candidates.ts'

// The judgment on a Candidate, which data/verdicts.json records for review
export type Verdict = {
  ott: number
  taxonName: string
  // Whether an English common name covers exactly this clade, so it can be
  // guessed
  accept: boolean
  // The name players see, such as `Owls`
  displayName: string
  // Other names players may type for it
  aliases: string[]
  // Whether it's well known enough to be a Puzzle's Answer
  answer: boolean
  reason: string
}

// Sends a prompt with a JSON schema for the reply, and returns the reply
export type Reviewer = (prompt: string, schema: object) => Promise<unknown>

export const VERDICT_INSTRUCTIONS = `You review entries for a daily guessing game about the tree of life. Players type the English name of a clade, and the game places it on a time-scaled tree. Each entry is a node of the Open Tree of Life with the English names Wikidata and Wikipedia give it.

For each entry, decide:

- accept: true only if an English common name that ordinary English speakers use covers exactly this clade: every member of it, and nothing outside it. Reject when:
  - the only names are scientific, technical, or obscure. You may still accept when a common name is in wide use but missing from the list, such as "cats" for Felidae, and give it as displayName
  - the name covers a paraphyletic or polyphyletic group, such as "lizards" (excludes snakes), "fish", "reptiles" (excludes birds), "monkeys", "vultures", "algae", "worms", or "shrimp"
  - the name belongs to a different node, such as "cat" on a genus when it means the domestic cat species, or "robin" on a species when sharedNames shows it's ambiguous and this isn't the usual meaning
  - the entry is a hybrid, a breed, or a wild subspecies, variety, or form. Accept a domesticated form with a familiar name, such as "Dog", "Horse", "Chicken", or "Pig", since players know it as its own kind
- Don't reject an entry for its intruders: species outside the taxon that the tree places inside its node. The pipeline already drops entries with too many, and a few don't change what the name means
- displayName: the name players see, in sentence case. Use the plural for a group ("Owls", "Cats", "Flowering plants") and the singular for a species ("Snowy owl", "Lion"). Empty when rejected
- aliases: other names a player might type for exactly this clade, such as "Strigiformes"' common names "owl", "owls". Include the scientific name. Leave out names that also mean another clade
- answer: true only if a typical adult would recognize displayName and could plausibly guess it, such as "Owls", "Sharks", "Mushrooms", "Lion", or "Roses". False for most species and for groups only specialists know
- reason: one short sentence

Reply with one verdict per entry, in any order, identified by ott.`

export const VERDICT_SCHEMA = {
  type: `object`,
  properties: {
    verdicts: {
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
  required: [`verdicts`],
  additionalProperties: false,
}

const describeCandidate = (candidate: Candidate) => ({
  ott: candidate.ott,
  taxonName: candidate.taxonName,
  rank: candidate.rank || `unranked`,
  names: candidate.names,
  species: candidate.species,
  ageMya: Math.round(candidate.age * 10) / 10,
  lineage: candidate.lineage,
  sharedNames: candidate.sharedNames,
  wikipedia: candidate.article,
  wikimediaSites: candidate.sitelinks,
  intruders: candidate.intruders,
})

type ReplyVerdict = Omit<Verdict, `taxonName`>

// Asks the reviewer for verdicts on a batch of candidates, and returns one per
// candidate. Fails when the reply misses a candidate, so the batch can be
// retried
export const reviewCandidates = async (
  candidates: Candidate[],
  review: Reviewer,
): Promise<Verdict[]> => {
  const prompt = `${VERDICT_INSTRUCTIONS}\n\nEntries:\n${JSON.stringify(candidates.map(describeCandidate), null, 1)}`
  const reply = (await review(prompt, VERDICT_SCHEMA)) as {
    verdicts: ReplyVerdict[]
  }
  const verdictsByOtt = new Map(
    reply.verdicts.map(verdict => [verdict.ott, verdict]),
  )
  return candidates.map(({ ott, taxonName }) => {
    const verdict = verdictsByOtt.get(ott)
    if (!verdict) {
      throw new Error(`The reply has no verdict for OTT ${ott}`)
    }
    return {
      ott,
      taxonName,
      accept: verdict.accept,
      displayName: verdict.accept ? verdict.displayName.trim() : ``,
      aliases: verdict.accept ? verdict.aliases : [],
      answer: verdict.accept && verdict.answer,
      reason: verdict.reason,
    }
  })
}
