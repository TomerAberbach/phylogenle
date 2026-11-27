import { PLURAL_ENDINGS, toPluralStem } from '~/puzzle/spellings.ts'

/**
 * Indexes the Guess names for `findMatches`, each with its text lowercased and
 * without accents, so "é" matches "e". A Clade's first name is its Display name
 */
export const toSearchable = (
  names: readonly (readonly [name: string, ott: number])[],
): SearchableName[] => {
  const seen = new Set<number>()
  return names.map(([name, ott]) => {
    const isAlias = seen.has(ott)
    seen.add(ott)
    return { name, ott, isAlias, key: normalize(name) }
  })
}

/** The typed text, prepared to match the keys of `toSearchable` */
export const normalizeQuery = (text: string): string => normalize(text.trim())

/**
 * The Guess names that match the query, leaving out guessed Clades, one per
 * Clade. A name that is the query, in the singular or the plural, ranks first.
 * Then a name ranks higher where the query is a whole word of it, in the
 * singular or the plural, than where it starts a word, and last where it's
 * inside a word. Of two such matches, the one at the name's start ranks higher,
 * so "rose" offers Roses before Alpine rose, and "carp" offers Common carp
 * before Carpenter ants. An alias other than the query ranks after the Display
 * names with a word it starts. Names of a rank keep their order in `searchable`,
 * which lists Display names first, so a Clade shows its Display name when that
 * ranks as high as an alias. Without any match, it's the first guessed Clade's
 * name that matches
 */
export const findMatches = (
  searchable: SearchableName[],
  query: string,
  guessedOtts: ReadonlySet<number>,
): Matches => {
  if (query === ``) {
    return { kind: `blank` }
  }
  // The query, and the start of its plural, so "fly" matches "flies"
  const variants = [...new Set([query, toPluralStem(query)])]
  // Each Clade's best match, by OTT, in the order of `searchable`
  const best = new Map<number, Ranked & { index: number }>()
  let guessed: string | null = null
  for (const [index, { name, ott, isAlias, key }] of searchable.entries()) {
    const current = best.get(ott)
    const matching = variants.filter(variant => key.includes(variant))
    if (current?.rank === 0 || matching.length === 0) {
      continue
    }
    if (guessedOtts.has(ott)) {
      guessed ??= name
      continue
    }
    for (const variant of matching) {
      const ranked = rankMatch(key, variant, isAlias)
      const kept = best.get(ott)
      if (!kept || ranked.rank < kept.rank) {
        best.set(ott, { ...ranked, index })
      }
    }
  }
  // Grouped by rank instead of sorted, since the ranks are few
  const byRank: (Ranked & { index: number })[][] = []
  for (const ranked of best.values()) {
    ;(byRank[ranked.rank] ??= []).push(ranked)
  }
  const [first, ...rest] = byRank
    .flat()
    .slice(0, MAX_SUGGESTIONS)
    .map(({ index, start, length }): GuessNameOption => {
      const { name, ott, key } = searchable[index]!
      return {
        id: `${ott}:${name}`,
        name,
        ott,
        // The position holds in the name only when normalizing kept its length
        match: key.length === name.length ? { start, length } : null,
      }
    })
  return first
    ? { kind: `options`, options: [first, ...rest] }
    : { kind: `none`, guessedName: guessed }
}

const MAX_SUGGESTIONS = 8

/**
 * The best place the query occurs in the key, which holds it, and its rank
 * there, lower first
 */
const rankMatch = (key: string, query: string, isAlias: boolean): Ranked => {
  let best: Ranked = { rank: Infinity, start: -1, length: query.length }
  for (
    let start = key.indexOf(query);
    start !== -1;
    start = key.indexOf(query, start + 1)
  ) {
    const startsWord = start === 0 || !isWordCharacter(key[start - 1])
    const isWholeWord = startsWord && endsWord(key, start + query.length)
    const isWholeName =
      start === 0 && PLURAL_ENDINGS.some(ending => key === `${query}${ending}`)
    const rank = isWholeName
      ? 0
      : startsWord
        ? (isWholeWord ? 1 : 3) + (start === 0 ? 0 : 1) + (isAlias ? 4 : 0)
        : isAlias
          ? 10
          : 9
    if (rank < best.rank) {
      best = { rank, start, length: query.length }
    }
  }
  return best
}

/** Whether a word ends at `end`, or after a plural ending there */
const endsWord = (key: string, end: number): boolean =>
  PLURAL_ENDINGS.some(
    ending =>
      key.startsWith(ending, end) && !isWordCharacter(key[end + ending.length]),
  )

const isWordCharacter = (character: string | undefined): boolean =>
  character !== undefined && /[\p{L}\p{N}]/u.test(character)

const normalize = (text: string): string =>
  text
    .normalize(`NFD`)
    .replaceAll(/\p{Mn}/gu, ``)
    .toLowerCase()

/** A searchable Guess name, with its normalized text */
export type SearchableName = {
  name: string
  ott: number
  isAlias: boolean
  key: string
}

/** What the typed text matches */
export type Matches =
  | { kind: `blank` }
  | { kind: `options`; options: [GuessNameOption, ...GuessNameOption[]] }
  /** The text matches no Clade the player can still pick */
  | {
      kind: `none`
      /** The guessed Clade the text matches, if any */
      guessedName: string | null
    }

/**
 * A matching name, with where the query matched in it, or null when that
 * position doesn't carry over to the name
 */
export type GuessNameOption = {
  id: string
  name: string
  ott: number
  match: { start: number; length: number } | null
}

/**
 * Where the query or its plural's start matched in a name's key, its length,
 * and its rank there, lower first
 */
type Ranked = { rank: number; start: number; length: number }
