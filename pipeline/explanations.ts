import { indexNodesByOtt } from '../app/game/tree.ts'
import type { GameTree } from '../app/game/tree.ts'
import { containsName } from './names/contains-name.ts'
import type { AskClaude } from './sources/claude.ts'

/**
 * Asks Claude to write an Explanation of each Clade, and returns those that
 * fit. Logs each Clade it leaves out, which a later run asks about again
 */
export const askForExplanations = async (
  subjects: ExplanationSubject[],
  ask: AskClaude,
): Promise<Map<number, Explanation>> => {
  const reply = (await ask(
    `${INSTRUCTIONS}\n\nClades:\n${JSON.stringify(
      subjects.map(({ ott, name, isSpecies, members, intro }) => ({
        ott,
        name,
        kind: isSpecies ? `species` : `group`,
        members: members.map(member => [member.ott, member.name]),
        wikipedia: intro.slice(0, MAX_INTRO_LENGTH),
      })),
    )}`,
    REPLY_SCHEMA,
  )) as { clades: ({ ott: number } & Explanation)[] }
  const written = new Map<number, Explanation>()
  for (const { ott, name, members } of subjects) {
    const explanation = reply.clades.find(clade => clade.ott === ott)
    const problem = explanation
      ? findProblem(explanation, { name, members })
      : `no reply`
    if (problem === null) {
      const { sentence, shortText, photoMembers } = explanation!
      written.set(ott, { sentence, shortText, photoMembers })
    } else {
      console.warn(`Left out the Explanation of ${name}: ${problem}`)
    }
  }
  return written
}

/** The nodes of the Clades without an Explanation, or renamed since */
export const listUnexplained = (
  tree: GameTree,
  explanations: ReadonlyMap<number, Pick<SavedExplanation, `name`>>,
): number[] =>
  tree.otts
    .keys()
    .filter(node => {
      const ott = tree.otts[node]!
      return ott !== 0 && explanations.get(ott)?.name !== tree.names[node]
    })
    .toArray()

/** The nodes of the best-known Clades inside each node, best known first */
export const listBestKnownMembers = (
  tree: GameTree,
  /** The OTTs of the Clades to list, best known first */
  ranked: readonly number[],
): number[][] => {
  const members: number[][] = tree.parents.map(() => [])
  const nodesByOtt = indexNodesByOtt(tree.otts)
  for (const ott of ranked) {
    const member = nodesByOtt.get(ott)!
    for (
      let node = tree.parents[member]!;
      node !== -1;
      node = tree.parents[node]!
    ) {
      if (members[node]!.length < MAX_MEMBERS) {
        members[node]!.push(member)
      }
    }
  }
  return members
}

/** Why an Explanation can't be shown, or null when it can */
const findProblem = (
  { sentence, shortText, photoMembers }: Explanation,
  { name, members }: Pick<ExplanationSubject, `name` | `members`>,
): string | null => {
  const allowed = new Set(members.map(({ ott }) => ott))
  if (!sentence.trim() || !shortText.trim()) {
    return `blank text`
  }
  if (sentence.length > MAX_SENTENCE_LENGTH) {
    return `a sentence of ${sentence.length} characters`
  }
  if (shortText.length > MAX_SHORT_TEXT_LENGTH) {
    return `short text of ${shortText.length} characters`
  }
  if (containsName(shortText, name)) {
    return `short text that repeats the name`
  }
  return photoMembers.every(ott => allowed.has(ott))
    ? null
    : `a member it wasn't offered`
}

/** What a Clade is, in everyday words, the same on every Puzzle */
export type Explanation = {
  /** One plain sentence about the Clade */
  sentence: string
  /** The few words under its name on a chip, such as "turkeys, chickens" */
  shortText: string
  /** Up to three Clades inside it, by OTT, whose Photos show its breadth */
  photoMembers: number[]
}

/** A Clade to explain */
export type ExplanationSubject = {
  ott: number
  /** Its Display name */
  name: string
  isSpecies: boolean
  /** Its best-known Clades that have a Photo */
  members: { ott: number; name: string }[]
  /** Its English Wikipedia article's introduction, or an empty string */
  intro: string
}

/** An Explanation as saved, with the Display name it was written for */
export type SavedExplanation = { ott: number; name: string } & Explanation

/** The most members to offer for each Clade */
const MAX_MEMBERS = 20

/** The most characters of an introduction to send */
const MAX_INTRO_LENGTH = 1200
/** The most characters of a sentence, about three lines on a phone */
const MAX_SENTENCE_LENGTH = 110
/** The most characters of short text that fit on a chip */
const MAX_SHORT_TEXT_LENGTH = 34

/** What to write about each Clade, before the list of Clades */
const INSTRUCTIONS = `Explain each clade below to an adult who never studied biology and doesn't recognize its name. For each, write:
- sentence: one plain sentence, at most 14 words and 100 characters, saying what it is. Start with a noun phrase, such as "Fish with skeletons of cartilage instead of bone." Help the reader picture it. When what sets it apart shows only in anatomy, embryos, cells, or DNA, name its most familiar members instead, such as "Starfish, sea urchins, sharks, birds, and all other animals with backbones." Otherwise say what sets it apart from related groups. Either way, claim nothing that's also true of those. Use no scientific term or group name a newcomer wouldn't know
- shortText: at most 30 characters, lowercase except proper nouns, no final period. For a group, its two or three most familiar everyday members, such as "turkeys, chickens, quails", spread across its breadth, none of them inside another, as birds are inside dinosaurs. Use only members a newcomer pictures at once. If fewer than two are that familiar, instead say what it looks like or lives like, such as "tiny pond animals". For a species, what it is, such as "spotted wild cat". Never use the clade's name, in the singular or the plural, or a word that means the same, so a chip for Butter bean never says "butter bean"
- photoMembers: for a group, the otts of up to three clades from its members list that a newcomer would recognize, as different from each other as possible. Never pick one inside another. For a species, or when none is recognizable, leave it empty

Be accurate: every example must belong to the clade. Base the text on its Wikipedia introduction, adding only what you're sure of. Reply with every clade, by its ott.`

/** The JSON schema of Claude's reply */
const REPLY_SCHEMA = {
  type: `object`,
  properties: {
    clades: {
      type: `array`,
      items: {
        type: `object`,
        properties: {
          ott: { type: `integer` },
          sentence: { type: `string` },
          shortText: { type: `string` },
          photoMembers: {
            type: `array`,
            items: { type: `integer` },
            maxItems: 3,
          },
        },
        required: [`ott`, `sentence`, `shortText`, `photoMembers`],
        additionalProperties: false,
      },
    },
  },
  required: [`clades`],
  additionalProperties: false,
}
