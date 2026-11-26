import type { AskClaude } from '../sources/claude.ts'
import type { Candidate } from './candidates.ts'
import { replySchema, toVerdict } from './verdicts.ts'
import type { AcceptedVerdict, ReplyVerdict, Verdict } from './verdicts.ts'

/**
 * Asks the reviewer to check a batch of accepted Verdicts' names, and returns
 * each Verdict audited, with the reviewer's corrections. A correction's reason
 * replaces the review's, so the Verdict records why it changed. `candidates`
 * gives each Clade's size, lineage, and best-known members. `focus`, when
 * given, asks the reviewer to check one rule closely, so a Verdict it leaves
 * alone doesn't become audited. Throws when a correction accepts with an empty
 * displayName
 */
export const auditVerdicts = async (
  verdicts: AcceptedVerdict[],
  candidates: ReadonlyMap<number, Candidate>,
  review: AskClaude,
  focus?: string,
): Promise<Verdict[]> => {
  const entries = verdicts.map(
    ({ ott, taxonName, displayName, aliases, answer }) => ({
      ott,
      taxonName,
      speciesCount: candidates.get(ott)?.speciesCount,
      lineage: candidates.get(ott)?.lineage,
      examples: candidates.get(ott)?.examples,
      displayName,
      aliases,
      answer,
    }),
  )
  const instructions = focus
    ? `${AUDIT_INSTRUCTIONS}\n\nThis pass checks one rule closely: ${focus}`
    : AUDIT_INSTRUCTIONS
  const prompt = `${instructions}\n\nEntries:\n${JSON.stringify(entries, null, 1)}`
  const reply = (await review(prompt, replySchema(`corrections`))) as {
    corrections: ReplyVerdict[]
  }
  const corrections = new Map(
    reply.corrections.map(correction => [correction.ott, correction]),
  )
  return verdicts.map(verdict => {
    const correction = corrections.get(verdict.ott)
    return correction
      ? toVerdict(
          verdict,
          { ...correction, reason: `Audit: ${correction.reason}` },
          { audited: true },
        )
      : // A pass with a focus checks only one rule
        { ...verdict, audited: verdict.audited || !focus }
  })
}

const AUDIT_INSTRUCTIONS = `You audit the names in a daily guessing game about the tree of life. Players type the English name of a clade, and the game places it on a time-scaled tree. An earlier review accepted each entry below, giving the name players see (displayName), other names they may type (aliases), and whether it can be a day's answer. Names came from Wikidata, which anyone can edit, so some may be vandalized, wrong, or misleading.

Check each entry:

- displayName and every alias must be a real name for exactly this clade (taxonName, with its species count, lineage, and examples of its best-known members): an everyday English name, a technical English name such as "squamates", or the scientific name. Flag a joke, slur, vandalism, misspelling, or a name in another language that English speakers don't use
- a name must not mean a broader, narrower, or different group: "Bears" on a single bear genus, "Ape" on gibbons only, or a species' name on its genus
- displayName must be the everyday English name an English speaker knows best, or a technical English name when there's no everyday one, or else the scientific name. Write English names in sentence case, plural for a group and singular for a species
- answer must be true only if displayName is an everyday name a typical adult would recognize and could plausibly guess, and false for technical and scientific names

Reply only with the entries that need a change, giving every field's corrected value. To drop an entry from the game, set accept to false. Give the reason for the change in one short sentence.`
