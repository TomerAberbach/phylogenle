/** A Wikimedia Commons file's page, which credits its author and license */
export const writeCommonsUrl = (file: string): string =>
  `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`

/** The English Wikipedia article's URL, from its title */
export const writeWikipediaUrl = (article: string): string =>
  `https://en.wikipedia.org/wiki/${encodeURIComponent(article)}`
