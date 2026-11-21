/**
 * Indexes the Guess names for `findMatches`, each with its text lowercased and
 * without accents, so "é" matches "e"
 */
export const toSearchable = (
  names: readonly (readonly [name: string, ott: number])[],
): SearchableName[] =>
  names.map(([name, ott]) => ({ name, ott, key: normalize(name) }))

/** The typed text, prepared to match the keys of `toSearchable` */
export const normalizeQuery = (text: string): string => normalize(text.trim())

/**
 * The Guess names that match the query, leaving out guessed Clades, one per
 * Clade. A name that is the query, in the singular or the plural, ranks first.
 * Then a name ranks higher where the query is a whole word of it, in the
 * singular or the plural, than where it starts a word, and last where it's
 * inside a word. Of two such matches, the one at the name's start ranks higher,
 * so "rose" offers Roses before Alpine rose, and "carp" offers Common carp
 * before Carpenter ants. Names of a rank keep their order in `searchable`,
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
  const options: RankedOption[] = []
  // Each Clade's index in `options`
  const indexes = new Map<number, number>()
  let guessed: string | null = null
  for (const { name, ott, key } of searchable) {
    const ranked = rankMatch(key, query)
    if (!ranked) {
      continue
    }
    if (guessedOtts.has(ott)) {
      guessed ??= name
      continue
    }
    const option = { id: `${ott}:${name}`, name, ott, ...ranked }
    const index = indexes.get(ott)
    if (index === undefined) {
      indexes.set(ott, options.push(option) - 1)
    } else if (options[index]!.rank > option.rank) {
      options[index] = option
    }
  }
  const [first, ...rest] = options
    .sort((left, right) => left.rank - right.rank)
    .slice(0, MAX_SUGGESTIONS)
    .map(({ rank: _rank, ...option }) => option)
  return first
    ? { kind: `options`, options: [first, ...rest] }
    : { kind: `none`, guessedName: guessed }
}

const MAX_SUGGESTIONS = 8

/**
 * The best place the query occurs in the key, and its rank there, lower first,
 * or undefined when it doesn't occur
 */
const rankMatch = (
  key: string,
  query: string,
): Pick<RankedOption, `rank` | `match`> | undefined => {
  let best: Pick<RankedOption, `rank` | `match`> | undefined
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
        ? (isWholeWord ? 1 : 3) + (start === 0 ? 0 : 1)
        : 5
    if (!best || rank < best.rank) {
      best = { rank, match: { start, length: query.length } }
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

const PLURAL_ENDINGS = [``, `s`, `es`]

const isWordCharacter = (character: string | undefined): boolean =>
  character !== undefined && /[\p{L}\p{N}]/u.test(character)

const normalize = (text: string): string =>
  text
    .normalize(`NFD`)
    .replaceAll(/\p{Mn}/gu, ``)
    .toLowerCase()

/** A searchable Guess name, with its normalized text */
export type SearchableName = { name: string; ott: number; key: string }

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
 * A matching name, with where the query matched in its normalized text, which
 * holds in the name too when normalizing kept its length
 */
export type GuessNameOption = {
  id: string
  name: string
  ott: number
  match: { start: number; length: number }
}

/** A matching name with its rank, lower first */
type RankedOption = GuessNameOption & { rank: number }
