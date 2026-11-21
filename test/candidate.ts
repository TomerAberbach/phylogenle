import type { Candidate } from '../pipeline/names/candidates.ts'

/** A Candidate with filler in every field the overrides leave out */
export const candidate = (
  ott: number,
  overrides: Partial<Candidate> = {},
): Candidate => ({
  ott,
  names: [],
  taxonName: `Taxon ${ott}`,
  rank: ``,
  article: ``,
  photo: ``,
  sitelinks: 0,
  age: 0,
  speciesCount: 1,
  lineage: [],
  sharedNames: [],
  examples: [],
  ...overrides,
})
