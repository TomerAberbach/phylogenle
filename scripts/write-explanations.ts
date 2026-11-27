// Asks Claude for an Explanation of each Clade in the game's data, from its
// English Wikipedia article's introduction, and saves them to
// data/explanations.json. Saves after every batch, so a rerun asks only about
// Clades without one, or renamed since
import { readGameData } from '../app/game/game-data-file.server.ts'
import {
  askForExplanations,
  listBestKnownMembers,
  listUnexplained,
} from '../pipeline/explanations.ts'
import {
  readCandidates,
  readExplanations,
  writeExplanations,
} from '../pipeline/files/data-files.ts'
import { GAME_DATA_PATH } from '../pipeline/files/paths.ts'
import { chunk } from '../pipeline/sources/chunk.ts'
import { askClaude, askInBatches } from '../pipeline/sources/claude.ts'
import { fetchIntros } from '../pipeline/sources/wikipedia.ts'

const BATCH_SIZE = 20

/** How many Clades' introductions to fetch before asking about them */
const FETCH_SIZE = 400

const { tree, fame, species, articles } = readGameData(GAME_DATA_PATH)
const speciesOtts = new Set(species)
const articlesByOtt = new Map(articles)
const withPhotos = new Set(
  readCandidates()
    .filter(({ photo }) => photo)
    .map(({ ott }) => ott),
)
const membersByNode = listBestKnownMembers(
  tree,
  fame.filter(ott => withPhotos.has(ott)),
)

const explanations = readExplanations()
for (const nodes of chunk(listUnexplained(tree, explanations), FETCH_SIZE)) {
  const intros = await fetchIntros(
    nodes
      .map(node => articlesByOtt.get(tree.otts[node]!))
      .filter(article => article !== undefined),
  )
  await askInBatches({
    items: nodes.map(node => {
      const ott = tree.otts[node]!
      return {
        ott,
        name: tree.names[node]!,
        isSpecies: speciesOtts.has(ott),
        members: membersByNode[node]!.map(member => ({
          ott: tree.otts[member]!,
          name: tree.names[member]!,
        })),
        intro: intros.get(articlesByOtt.get(ott) ?? ``) ?? ``,
      }
    }),
    batchSize: BATCH_SIZE,
    ask: batch => askForExplanations(batch, askClaude),
    onBatch: (written, batch) => {
      for (const { ott, name } of batch) {
        const explanation = written.get(ott)
        if (explanation) {
          explanations.set(ott, { ott, name, ...explanation })
        }
      }
      writeExplanations(explanations)
    },
  })
}
console.log(`${explanations.size} Clades have Explanations`)
