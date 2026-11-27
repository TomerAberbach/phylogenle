import { spellings } from '../../app/puzzle/spellings.ts'

/**
 * Whether the text has the name as words of its own, in the singular or the
 * plural, ignoring case and any scientific name in parentheses after it
 */
export const containsName = (text: string, name: string): boolean =>
  spellings(name.replace(/ \([^)]*\)$/u, ``))
    .filter(spelling => spelling.length >= MIN_SPELLING_LENGTH)
    .some(spelling =>
      new RegExp(
        String.raw`(?<!\w)${RegExp.escape(spelling)}(?!\w)`,
        `iu`,
      ).test(text),
    )

/**
 * The shortest spelling to look for. Stripping an ending can leave a common
 * word, such as "be" from "Bees"
 */
const MIN_SPELLING_LENGTH = 3
