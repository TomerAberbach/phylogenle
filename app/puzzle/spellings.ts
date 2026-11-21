/**
 * The spellings of a name in the singular and the plural, lowercased, so
 * "Fly" and "Flies" or "Owl" and "Owls" count as one name
 */
export const spellings = (name: string): string[] => {
  const lower = name.trim().toLowerCase()
  return [
    ...PLURAL_ENDINGS.map(ending => `${lower}${ending}`),
    `${toPluralStem(lower)}s`,
    lower.replace(/s$/u, ``),
    lower.replace(/es$/u, ``),
    lower.replace(/ies$/u, `y`),
  ]
}

/**
 * The text a name's plural starts with: the name, or for one ending in "y",
 * such as "fly", the name with "ie", as in "flies"
 */
export const toPluralStem = (name: string): string => name.replace(/y$/u, `ie`)

/** What a plural adds to its singular or plural stem */
export const PLURAL_ENDINGS = [``, `s`, `es`]
