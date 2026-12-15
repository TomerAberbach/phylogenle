// Builds data/game/game.json.enc, which the app serves, from the accepted
// Verdicts in data/verdicts.json, encrypted with GAME_DATA_KEY
import { randomInt } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import {
  readGameData,
  writeGameData,
} from '../app/game/game-data-file.server.ts'
import { FACTS_PER_ANSWER } from '../app/puzzle/answer-facts.ts'
import { newestPuzzleNumber } from '../app/puzzle/puzzles.ts'
import { listUntried } from '../pipeline/answer-trials.ts'
import { listUnexplained } from '../pipeline/explanations.ts'
import {
  readAnswerFacts,
  readAnswerTrials,
  readArticleSitelinks,
  readCandidates,
  readExplanations,
  readNameGrammar,
  readOverrideAnswers,
  readReviewedTaxonNames,
  readVerdicts,
  readWikipediaArticles,
  writePhotoList,
} from '../pipeline/files/data-files.ts'
import { GAME_DATA_PATH, TAXONOMY_PATH } from '../pipeline/files/paths.ts'
import {
  buildGameData,
  listPhotos,
  listSchedulable,
} from '../pipeline/game-data.ts'
import { loadDatedTree } from '../pipeline/load-tree.ts'
import {
  listNamesWithoutMembers,
  listUnjudgedNames,
} from '../pipeline/names/name-grammar.ts'
import { listUnreviewedTaxonNames } from '../pipeline/names/reviewed-taxon-names.ts'
import { readTaxonLineages } from '../pipeline/tree/taxon-lineages.ts'

/**
 * Days within which to deploy the data. Until then the deployed data serves
 * Puzzles, so their Answers stay as they were
 */
const DEPLOY_MARGIN = 30

/**
 * Days within which to deploy data that replaces a kept Answer. Until then the
 * deployed data serves the Answer barred from the Answer pool
 */
const REPLACEMENT_MARGIN = 1

/** How many names without grammar the error lists */
const LISTED_UNJUDGED_NAMES = 5

const verdicts = readVerdicts().values().toArray()
const grammar = readNameGrammar()
const assertJudged = (names: string[], problem: string): void => {
  if (names.length > 0) {
    throw new Error(
      `${names.length} English Display names ${problem} in data/name-grammar.json, such as ${names.slice(0, LISTED_UNJUDGED_NAMES).join(`, `)}. Run \`pnpm data:grammar\``,
    )
  }
}
assertJudged(listUnjudgedNames(verdicts, grammar), `have no entry`)
assertJudged(listNamesWithoutMembers(verdicts, grammar), `have no member`)

const candidates = readCandidates()
const explanations = readExplanations()
const wikipediaArticles = readWikipediaArticles()
const trials = readAnswerTrials()
const previous = existsSync(GAME_DATA_PATH)
  ? readGameData(GAME_DATA_PATH)
  : undefined
const newestPuzzle = newestPuzzleNumber(new Date())
const keepThrough = newestPuzzle + DEPLOY_MARGIN
const untried = listUntried(
  listSchedulable(
    verdicts,
    new Map(candidates.map(candidate => [candidate.ott, candidate])),
    readArticleSitelinks(),
  ),
  trials,
).length
if (untried > 0) {
  throw new Error(
    `${untried} possible Answers haven't been tried under their Display names. Run \`pnpm data:trials\``,
  )
}
const tree = await loadDatedTree()
const { data, droppedAliases } = buildGameData({
  tree,
  candidates,
  verdicts,
  grammar,
  answerFacts: new Map(
    readAnswerFacts()
      .entries()
      .map(([ott, { facts }]) => [ott, facts]),
  ),
  explanations,
  trials,
  overrideAnswers: readOverrideAnswers(),
  taxonLineages: await readTaxonLineages(
    TAXONOMY_PATH,
    verdicts.map(({ ott }) => ott),
  ),
  articles: new Map(
    wikipediaArticles
      .entries()
      .filter(([, { article }]) => article)
      .map(([ott, { article }]) => [ott, article]),
  ),
  articleSitelinks: new Map(
    wikipediaArticles.entries().map(([ott, { sitelinks }]) => [ott, sitelinks]),
  ),
  previous,
  keepThrough,
  servedThrough: newestPuzzle + REPLACEMENT_MARGIN,
  randomInt,
})
const withoutFacts = data.answers.filter(
  ({ facts }) => facts.length !== FACTS_PER_ANSWER,
).length
if (withoutFacts > 0) {
  throw new Error(
    `${withoutFacts} scheduled Answers lack Answer facts in data/answer-facts.json.enc. Run \`pnpm data:facts\``,
  )
}
mkdirSync(dirname(GAME_DATA_PATH), { recursive: true })
writeGameData(GAME_DATA_PATH, data)
writePhotoList(listPhotos(data.tree, candidates))
console.log(
  `Saved ${data.tree.otts.filter(Boolean).length} clades in a tree of ${data.tree.parents.length} nodes, with ${data.answers.length} Answers scheduled through Puzzle ${data.schedule.length}`,
)

if (data.deployBefore !== null) {
  console.log(
    `\nThe data replaces an Answer barred from the Answer pool. Deploy before Puzzle ${data.deployBefore} starts anywhere on Earth, ${data.deployBefore - newestPuzzle} Puzzles from the newest`,
  )
}

const unexplained = listUnexplained(data.tree, explanations)
if (unexplained.length > 0) {
  console.log(
    `\n${unexplained.length} Clades lack an Explanation of their Display name. Run \`pnpm data:explanations\`, then this again:`,
  )
  for (const node of unexplained) {
    console.log(`  ${data.tree.names[node]}`)
  }
}

if (droppedAliases.length > 0) {
  console.log(
    `\nDropped ${droppedAliases.length} aliases that repeat another Clade's Display name or alias:`,
  )
  for (const { alias, clades } of droppedAliases) {
    console.log(`  ${alias}: ${clades.join(`, `)}`)
  }
}

const unreviewed = listUnreviewedTaxonNames(
  tree,
  data.answers,
  readReviewedTaxonNames(),
)
if (unreviewed.length > 0) {
  console.log(
    `\n${unreviewed.length} Answers have a scientific name that differs from the Dated tree's. Review each with \`pnpm data:review-taxon-name\`:`,
  )
  for (const { ott, taxonName, treeName } of unreviewed) {
    console.log(`  ${ott}: ${taxonName}, which the tree calls ${treeName}`)
  }
}
