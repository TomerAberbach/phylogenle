// Builds data/game/game.json.enc, which the app serves, from the accepted
// Verdicts in data/verdicts.json, encrypted with GAME_DATA_KEY
import { randomInt } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import {
  readGameData,
  writeGameData,
} from '../app/game/game-data-file.server.ts'
import { newestPuzzleNumber } from '../app/puzzle/puzzles.ts'
import {
  readCandidates,
  readCasing,
  readNameForms,
  readReviewedTaxonNames,
  readVerdicts,
  readWikipediaArticles,
} from '../pipeline/files/data-files.ts'
import { GAME_DATA_PATH } from '../pipeline/files/paths.ts'
import { buildGameData, listDroppedAliases } from '../pipeline/game-data.ts'
import { loadDatedTree } from '../pipeline/load-tree.ts'
import { listUnjudgedNames } from '../pipeline/names/casing.ts'
import {
  applyReviewedTaxonNames,
  listUnreviewedTaxonNames,
} from '../pipeline/names/reviewed-taxon-names.ts'

/**
 * Days within which to deploy the data. Until then the deployed data serves
 * Puzzles, so their Answers stay as they were
 */
const DEPLOY_MARGIN = 30

/** How many names without casing the error lists */
const LISTED_UNJUDGED_NAMES = 5

const reviewedTaxonNames = readReviewedTaxonNames()
// With reviewed scientific names, which decide whether a Display name is one
const verdicts = applyReviewedTaxonNames(
  readVerdicts().values().toArray(),
  reviewedTaxonNames,
)
const casing = readCasing()
const nameForms = readNameForms()
for (const [path, judgments] of [
  [`data/casing.json`, casing],
  [`data/name-forms.json`, nameForms],
] as const) {
  const unjudged = listUnjudgedNames(verdicts, judgments)
  if (unjudged.length > 0) {
    throw new Error(
      `${unjudged.length} English Display names have no entry in ${path}, such as ${unjudged.slice(0, LISTED_UNJUDGED_NAMES).join(`, `)}. Run \`pnpm data:casing\``,
    )
  }
}

const tree = await loadDatedTree()
const data = buildGameData({
  tree,
  candidates: readCandidates(),
  verdicts,
  casing,
  nameForms,
  articles: new Map(
    readWikipediaArticles()
      .entries()
      .filter(([, { article }]) => article)
      .map(([ott, { article }]) => [ott, article]),
  ),
  previous: existsSync(GAME_DATA_PATH)
    ? readGameData(GAME_DATA_PATH)
    : undefined,
  keepThrough: newestPuzzleNumber(new Date()) + DEPLOY_MARGIN,
  randomInt,
})
mkdirSync(dirname(GAME_DATA_PATH), { recursive: true })
writeGameData(GAME_DATA_PATH, data)
console.log(
  `Saved ${data.tree.otts.filter(Boolean).length} clades in a tree of ${data.tree.parents.length} nodes, with ${data.answers.length} Answers scheduled through Puzzle ${data.schedule.length}`,
)

const droppedAliases = listDroppedAliases(verdicts, data)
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
  reviewedTaxonNames,
)
if (unreviewed.length > 0) {
  console.log(
    `\n${unreviewed.length} Answers have a scientific name that differs from the Dated tree's. Review each in data/reviewed-taxon-names.json:`,
  )
  for (const { ott, taxonName, treeName } of unreviewed) {
    console.log(`  ${ott}: ${taxonName}, which the tree calls ${treeName}`)
  }
}
