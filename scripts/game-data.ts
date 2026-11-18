import type { GameData } from '../app/game.ts'
import { shuffle } from '../app/shuffle.ts'
import type { Candidate } from './candidates.ts'
import { induceSubtree } from './dated-tree.ts'
import type { DatedTree } from './dated-tree.ts'
import type { AcceptedVerdict, Verdict } from './verdicts.ts'

// Orders the Answers added to the schedule, so they don't follow the pool's
// order
const NEW_ANSWERS_SEED = 214_201_126

// Builds the game's data from the accepted Verdicts: the Dated tree pruned to
// the Guess pool and the splits between its Clades, every name players may
// type, and the Answer schedule. The schedule keeps the previous one's order,
// so Puzzles already played keep their Answers, and appends new Answers in a
// shuffled order. An Answer that left the pool leaves the schedule, which
// moves every later Puzzle's Answer
export const buildGameData = ({
  tree,
  candidates,
  verdicts,
  previousSchedule = [],
}: {
  tree: DatedTree
  candidates: Candidate[]
  verdicts: Verdict[]
  // The OTTs of the previous game data's Answers, in Puzzle order
  previousSchedule?: number[]
}): GameData => {
  const accepted = new Map(
    verdicts
      .filter((verdict): verdict is AcceptedVerdict => verdict.accept)
      .map(verdict => [verdict.ott, verdict]),
  )
  const subtree = induceSubtree(tree, node => accepted.has(tree.otts[node]!))
  const displayNames = disambiguate(
    [...subtree.otts].filter(ott => accepted.has(ott)),
    accepted,
  )

  const isPooled = (ott: number) => displayNames.has(ott)
  const otts = [...subtree.otts].map(ott => (isPooled(ott) ? ott : 0))
  const imagesByOtt = new Map(candidates.map(({ ott, image }) => [ott, image]))

  return {
    tree: {
      parents: [...subtree.parents],
      ages: [...subtree.ages].map(age => Math.round(age * 100) / 100),
      otts,
      names: otts.map(ott => (ott ? displayNames.get(ott)! : ``)),
    },
    aliases: listUniqueAliases(otts.filter(Boolean), accepted),
    answers: scheduleAnswers(
      otts.filter(ott => ott && accepted.get(ott)!.answer),
      previousSchedule,
    ).map(ott => ({ ott, image: imagesByOtt.get(ott) ?? `` })),
  }
}

const scheduleAnswers = (
  answerOtts: number[],
  previousSchedule: number[],
): number[] => {
  const pool = new Set(answerOtts)
  const kept = previousSchedule.filter(ott => pool.has(ott))
  const added = pool.difference(new Set(kept))
  return [
    ...kept,
    ...shuffle(
      [...added].toSorted((first, second) => first - second),
      NEW_ANSWERS_SEED,
    ),
  ]
}

// Gives each Clade its display name, adding the scientific name to names that
// more than one Clade has, such as `Robin (Erithacus rubecula)`
const disambiguate = (
  otts: number[],
  verdicts: ReadonlyMap<number, AcceptedVerdict>,
): Map<number, string> => {
  const counts = new Map<string, number>()
  for (const ott of otts) {
    const key = verdicts.get(ott)!.displayName.toLowerCase()
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return new Map(
    otts.map(ott => {
      const { displayName, taxonName } = verdicts.get(ott)!
      return [
        ott,
        counts.get(displayName.toLowerCase())! > 1
          ? `${displayName} (${taxonName})`
          : displayName,
      ]
    }),
  )
}

// Keeps the aliases that mean one Clade, and drops any that repeats a display
// name before disambiguation, so typing a name never means two things
const listUniqueAliases = (
  otts: number[],
  verdicts: ReadonlyMap<number, AcceptedVerdict>,
): [number, string[]][] => {
  const taken = new Set(
    otts.map(ott => verdicts.get(ott)!.displayName.toLowerCase()),
  )
  const owners = new Map<string, Set<number>>()
  for (const ott of otts) {
    for (const alias of verdicts.get(ott)!.aliases) {
      const key = alias.trim().toLowerCase()
      owners.set(key, (owners.get(key) ?? new Set()).add(ott))
    }
  }
  return otts
    .map((ott): [number, string[]] => {
      const seen = new Set<string>()
      const aliases = verdicts.get(ott)!.aliases.filter(alias => {
        const key = alias.trim().toLowerCase()
        const isUnique =
          key !== `` &&
          !taken.has(key) &&
          owners.get(key)!.size === 1 &&
          !seen.has(key)
        seen.add(key)
        return isUnique
      })
      return [ott, aliases.map(alias => alias.trim())]
    })
    .filter(([, aliases]) => aliases.length > 0)
}
