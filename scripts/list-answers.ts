// Prints the game data's Answers, with what each holds, for a person to read
// through. Relatives are printed together, since the Game tree's nodes are in
// depth-first order
import { readGameData } from '../app/game/game-data-file.server.ts'
import { readCandidates, readVerdicts } from '../pipeline/files/data-files.ts'
import { GAME_DATA_PATH } from '../pipeline/files/paths.ts'

const { tree, answers, aliases, answerFacts } = readGameData(GAME_DATA_PATH)
const factsByOtt = new Map(answerFacts)
const details = new Map(answers.map(answer => [answer.ott, answer]))
const aliasesByOtt = new Map(aliases)
const candidates = new Map(
  readCandidates().map(candidate => [candidate.ott, candidate]),
)
const verdicts = readVerdicts()

for (const [node, ott] of tree.otts.entries()) {
  if (!details.has(ott)) {
    continue
  }
  const candidate = candidates.get(ott)
  const { photo, article } = details.get(ott)!
  console.log(
    `${tree.names[node]} (${verdicts.get(ott)?.taxonName}, ${candidate?.speciesCount} species)`,
  )
  console.log(`  why: ${verdicts.get(ott)?.reason}`)
  if (candidate?.examples.length) {
    console.log(`  holds: ${candidate.examples.join(`, `)}`)
  }
  if (candidate?.lineage.length) {
    console.log(`  in: ${candidate.lineage.slice(0, 3).join(` < `)}`)
  }
  if (aliasesByOtt.get(ott)?.length) {
    console.log(`  also: ${aliasesByOtt.get(ott)!.join(`, `)}`)
  }
  console.log(article ? `  article: ${article}` : `  no article`)
  for (const [index, fact] of (factsByOtt.get(ott) ?? []).entries()) {
    console.log(`  hint ${index + 1}: ${fact}`)
  }
  if (!photo) {
    console.log(`  no photo`)
  } else if (photo.member) {
    console.log(`  pictured: ${photo.member.name}`)
  }
}
console.log(`\n${answers.length} Answers`)
