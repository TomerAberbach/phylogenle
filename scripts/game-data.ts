import type { GameData, Photo } from '../app/game.ts'
import { shuffle } from '../app/shuffle.ts'
import { indexNodesByOtt } from '../app/tree.ts'
import type { Candidate } from './candidates.ts'
import { induceSubtree } from './dated-tree.ts'
import type { DatedTree } from './dated-tree.ts'
import type { AcceptedVerdict, Verdict } from './verdicts.ts'

// Builds the game's data from the accepted Verdicts: the Dated tree pruned to
// the Guess pool and the splits between its Clades, every name players may
// type, and the Answer schedule. The schedule keeps the previous one's order,
// so Puzzles already played keep their Answers, and appends new Answers in
// the order `seed` shuffles them to. An Answer that left the pool leaves the
// schedule, which moves every later Puzzle's Answer. Later passes through the
// pool keep the previous data's seed, or else take `seed`
export const buildGameData = ({
  tree,
  candidates,
  verdicts,
  previous,
  seed,
}: {
  tree: DatedTree
  candidates: Candidate[]
  verdicts: Verdict[]
  previous?: Pick<GameData, `answers` | `passSeed`>
  // Random, so no one can work out the schedule from the pool
  seed: number
}): GameData => {
  const accepted = dropNestedNamesakes(
    tree,
    verdicts.filter((verdict): verdict is AcceptedVerdict => verdict.accept),
    new Map(candidates.map(({ ott, sitelinks }) => [ott, sitelinks])),
  )
  const subtree = induceSubtree(tree, node => accepted.has(tree.otts[node]!))
  const displayNames = disambiguate(
    [...subtree.otts].filter(ott => accepted.has(ott)),
    accepted,
  )

  const isPooled = (ott: number) => displayNames.has(ott)
  const otts = [...subtree.otts].map(ott => (isPooled(ott) ? ott : 0))

  return {
    tree: {
      parents: [...subtree.parents],
      ages: [...subtree.ages].map(age => Math.round(age * 100) / 100),
      otts,
      names: otts.map(ott => (ott ? displayNames.get(ott)! : ``)),
    },
    aliases: listUniqueAliases(otts.filter(Boolean), accepted),
    answers: choosePhotos(
      tree,
      scheduleAnswers(
        otts.filter(ott => ott && accepted.get(ott)!.answer),
        previous?.answers.map(({ ott }) => ott) ?? [],
        seed,
      ),
      displayNames,
      candidates,
    ),
    passSeed: previous?.passSeed ?? seed,
  }
}

// Keeps one of each set of Clades that share a display name where one contains
// another, such as Celery for both the species and its genus: the best known.
// Namesakes apart in the tree, such as two unrelated robins, stay
const dropNestedNamesakes = (
  tree: DatedTree,
  verdicts: AcceptedVerdict[],
  sitelinks: ReadonlyMap<number, number>,
): Map<number, AcceptedVerdict> => {
  const nodesByOtt = indexNodesByOtt(tree.otts)
  const contains = (ancestorOtt: number, ott: number): boolean => {
    const ancestor = nodesByOtt.get(ancestorOtt)
    for (
      let node = nodesByOtt.get(ott) ?? -1;
      node !== -1;
      node = tree.parents[node]!
    ) {
      if (node === ancestor) {
        return true
      }
    }
    return false
  }
  const dropped = new Set<number>()
  for (const namesakes of Map.groupBy(verdicts, ({ displayName }) =>
    displayName.toLowerCase(),
  ).values()) {
    const ranked = namesakes.toSorted(
      (first, second) =>
        (sitelinks.get(second.ott) ?? 0) - (sitelinks.get(first.ott) ?? 0),
    )
    for (const [index, verdict] of ranked.entries()) {
      const isNestedInKept = ranked
        .slice(0, index)
        .some(
          kept =>
            !dropped.has(kept.ott) &&
            (contains(kept.ott, verdict.ott) ||
              contains(verdict.ott, kept.ott)),
        )
      if (isNestedInKept) {
        dropped.add(verdict.ott)
      }
    }
  }
  return new Map(
    verdicts
      .filter(({ ott }) => !dropped.has(ott))
      .map(verdict => [verdict.ott, verdict]),
  )
}

// Gives each Answer its own photo, or else the photo of its best-known member
// by sitelinks, from the Guess pool when one there has a photo
const choosePhotos = (
  tree: DatedTree,
  answerOtts: number[],
  displayNames: ReadonlyMap<number, string>,
  candidates: Candidate[],
): GameData[`answers`] => {
  const imagesByOtt = new Map(
    candidates
      .filter(({ image }) => image)
      .map(({ ott, image }) => [ott, image]),
  )
  const photos = new Map<number, Photo>()
  for (const ott of answerOtts) {
    const file = imagesByOtt.get(ott)
    if (file) {
      photos.set(ott, { file, member: null })
    }
  }
  const lacking = new Set(answerOtts.filter(ott => !photos.has(ott)))
  const nodesByOtt = indexNodesByOtt(tree.otts)
  const members = candidates
    .filter(({ image }) => image)
    .toSorted(
      (first, second) =>
        Number(displayNames.has(second.ott)) -
          Number(displayNames.has(first.ott)) ||
        second.sitelinks - first.sitelinks,
    )
  for (const { ott, image, names, taxonName } of members) {
    for (
      let node = tree.parents[nodesByOtt.get(ott)!]!;
      node !== -1 && lacking.size > 0;
      node = tree.parents[node]!
    ) {
      const ancestor = tree.otts[node]!
      if (lacking.has(ancestor)) {
        lacking.delete(ancestor)
        photos.set(ancestor, {
          file: image,
          member: displayNames.get(ott) ?? names[0] ?? taxonName,
        })
      }
    }
  }
  return answerOtts.map(ott => ({ ott, photo: photos.get(ott) ?? null }))
}

const scheduleAnswers = (
  answerOtts: number[],
  previousSchedule: number[],
  seed: number,
): number[] => {
  const pool = new Set(answerOtts)
  const kept = previousSchedule.filter(ott => pool.has(ott))
  const added = pool.difference(new Set(kept))
  return [
    ...kept,
    ...shuffle(
      [...added].toSorted((first, second) => first - second),
      seed,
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
