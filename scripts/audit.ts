import type { Candidate } from './candidates.ts'
import type { AcceptedVerdict, Reviewer, Verdict } from './verdicts.ts'

const AUDIT_INSTRUCTIONS = `You audit the names in a daily guessing game about the tree of life. Players type the English name of a clade, and the game places it on a time-scaled tree. An earlier review accepted each entry below, giving the name players see (displayName), other names they may type (aliases), and whether it can be a day's answer. Names came from Wikidata, which anyone can edit, so some may be vandalized, wrong, or misleading.

Check each entry:

- displayName and every alias must be a real name for exactly this clade (taxonName, with its species count and lineage): an everyday English name, a technical English name such as "squamates", or the scientific name. Flag a joke, slur, vandalism, misspelling, or a name in another language that English speakers don't use
- a name must not mean a broader, narrower, or different group: "Bears" on a single bear genus, "Ape" on gibbons only, or a species' name on its genus
- displayName must be the everyday English name an English speaker knows best, or a technical English name when there's no everyday one, or else the scientific name. Write English names in sentence case, plural for a group and singular for a species
- answer must be true only if displayName is an everyday name a typical adult would recognize and could plausibly guess, and false for technical and scientific names

Reply only with the entries that need a change, giving every field's corrected value. To drop an entry from the game, set accept to false. Give the reason for the change in one short sentence.`

const AUDIT_SCHEMA = {
  type: `object`,
  properties: {
    corrections: {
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
  required: [`corrections`],
  additionalProperties: false,
}

type Correction = {
  ott: number
  accept: boolean
  displayName: string
  aliases: string[]
  answer: boolean
  reason: string
}

// Asks the reviewer to check a batch of accepted Verdicts' names, and returns
// each Verdict audited, with the reviewer's corrections. A correction's reason
// replaces the review's, so the Verdict records why it changed. `candidates`
// gives each Clade's size and lineage
export const auditVerdicts = async (
  verdicts: AcceptedVerdict[],
  candidates: ReadonlyMap<number, Candidate>,
  review: Reviewer,
): Promise<Verdict[]> => {
  const entries = verdicts.map(
    ({ ott, taxonName, displayName, aliases, answer }) => ({
      ott,
      taxonName,
      species: candidates.get(ott)?.species,
      lineage: candidates.get(ott)?.lineage,
      displayName,
      aliases,
      answer,
    }),
  )
  const prompt = `${AUDIT_INSTRUCTIONS}\n\nEntries:\n${JSON.stringify(entries, null, 1)}`
  const reply = (await review(prompt, AUDIT_SCHEMA)) as {
    corrections: Correction[]
  }
  const corrections = new Map(
    reply.corrections.map(correction => [correction.ott, correction]),
  )
  return verdicts.map(verdict => {
    const correction = corrections.get(verdict.ott)
    if (!correction) {
      return { ...verdict, audited: true }
    }
    const { ott, taxonName, names } = verdict
    const reason = `Audit: ${correction.reason}`
    return correction.accept
      ? {
          ott,
          taxonName,
          names,
          reason,
          accept: true,
          displayName: correction.displayName.trim(),
          aliases: correction.aliases,
          answer: correction.answer,
          audited: true,
        }
      : { ott, taxonName, names, reason, accept: false }
  })
}
