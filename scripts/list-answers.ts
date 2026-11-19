// Prints the game data's Answers, with what each holds, for a person to read
// through. Relatives are printed together, in the game tree's depth-first
// order
import { readGameData } from '../app/game-data-file.server.ts'
import { readCandidates, readVerdicts } from './data-files.ts'
import { GAME_DATA_PATH } from './paths.ts'

const { tree, answers, aliases } = readGameData(GAME_DATA_PATH)
const photos = new Map(answers.map(({ ott, photo }) => [ott, photo]))
const aliasesByOtt = new Map(aliases)
const candidates = new Map(
  readCandidates().map(candidate => [candidate.ott, candidate]),
)
const verdicts = readVerdicts()

const children: number[][] = tree.parents.map(() => [])
for (let node = 1; node < tree.parents.length; node++) {
  children[tree.parents[node]!]!.push(node)
}
const stack = [0]
while (stack.length > 0) {
  const node = stack.pop()!
  stack.push(...children[node]!.toReversed())
  const ott = tree.otts[node]!
  if (!photos.has(ott)) {
    continue
  }
  const candidate = candidates.get(ott)
  const photo = photos.get(ott)
  console.log(
    `${tree.names[node]} (${verdicts.get(ott)?.taxonName}, ${candidate?.species} species)`,
  )
  if (candidate?.examples.length) {
    console.log(`  holds: ${candidate.examples.join(`, `)}`)
  }
  if (candidate?.lineage.length) {
    console.log(`  in: ${candidate.lineage.slice(0, 3).join(` < `)}`)
  }
  if (aliasesByOtt.get(ott)?.length) {
    console.log(`  also: ${aliasesByOtt.get(ott)!.join(`, `)}`)
  }
  if (!photo) {
    console.log(`  no photo`)
  } else if (photo.member) {
    console.log(`  pictured: ${photo.member}`)
  }
}
console.log(`\n${answers.length} Answers`)
