/** The English Wikipedia article's URL, from its title */
export const writeWikipediaUrl = (article: string): string =>
  `https://en.wikipedia.org/wiki/${encodeURIComponent(article)}`
