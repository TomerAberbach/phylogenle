# pipeline

The modules the data steps in `scripts/` share. `files/` reads and writes the
pipeline's files, `sources/` queries Wikidata, Wikipedia, and Claude, `tree/`
parses and patches the Dated tree, and `names/` links Wikidata items to nodes
and turns their names into Candidates and Verdicts. At the top level,
`load-tree.ts` loads the Dated tree with every name applied, and `game-data.ts`
and `answer-schedule.ts` build the game's data.

Keep every SPARQL query in `sources/wikidata.ts`, and split a query's values
into batches with `forEachQueryBatch` in `sources/sparql.ts`. Read and write
`data/` and `data/raw/` only through `files/data-files.ts`.

Send every request to Wikidata and Wikipedia through `fetchWithRetries` in
`sources/fetch-with-retries.ts`, one at a time. It sends the User-Agent with the
maintainer's contact, `WIKIMEDIA_CONTACT` in `.env`, which Wikimedia's rate
limits require for 200 requests a minute instead of 10, spaces requests to each
service a second apart, and waits as long as `Retry-After` asks. Pass `maxlag`
to the Action APIs, as `sources/wikipedia.ts` does. Pace one-off lookups outside
the pipeline the same way.

- Load the tree with `loadDatedTree` in `pipeline/load-tree.ts`, never by
  parsing the file alone. The Dated tree lost the labels of some clades, such as
  Carnivora, and has none for **Broken taxa** or for groups the taxonomy lacks,
  such as pinnipeds. The loader names Lost clades at the common ancestor of
  their tips in the synthesis, places each Broken taxon at the node that best
  matches its members in the taxonomy, and names the clades of Suggested names
- Many Wikidata items lack an OTT the tree has. Sharks' item has none, and
  penguins' has Spheniscidae's, though the tree names the node Sphenisciformes.
  `findLinks` in `names/link-items.ts` links items to nodes through the IDs the
  taxonomy and Wikidata share, such as NCBI's, when the item's scientific name
  is the taxon's or a synonym. It also links them through taxa whose members are
  all of a named node, and through items for a common name, which can hold the
  best-known article. Candidates pool the names of every item linked to their
  node
- A common-name item linked to two taxa is dropped. To drop a wrong statement
  instead, such as "snake" naming the legless lizard _Anniella_, list it in
  `data/ignored-common-names.json`, then run `pnpm data:wikidata` and the rest
  of the pipeline. Don't delete `data/raw/wikidata-links.tsv` by hand, because
  the rows fetched for its links would then mark their nodes linked
- `data:wikidata` saves every answer in `data/raw/wikidata-statements/` and asks
  only about what it hasn't asked about, so running it after a Tree patch is
  quick. Pass `--rescan` to ask about every tip and link again, such as to find
  articles written since. It takes over half an hour, so do it rarely
- `data/tree-patches.json` adds taxa the Dated tree lacks, such as the dog and
  the Tasmanian devil, and relabels tips it labels as another taxon. Give each
  added tip's age a source. An added tip leaves every other node's age as it
  was. After a change, run `pnpm data:wikidata` and the rest of the pipeline
- Claude runs through `askClaude` in `sources/claude.ts`, on the user's
  subscription. Ask about many items with `askInBatches`, which retries a failed
  batch and passes each reply on to be saved
- Named nodes have Open Tree Taxonomy IDs, which Wikidata stores as P9157.
  Unnamed **Splits** matter too, because a **Split age** is often an unnamed
  node's age. Keep them with `induceSubtree` in `dated-tree.ts`
- Where Open Tree has a polytomy, the Dated tree resolved it at random, and the
  resolving nodes' ages are interpolated
- Tree helpers the game also needs, such as `findCommonAncestor`, are in
  `app/game/tree.ts`. The pipeline's own, such as `countTips`, are in
  `tree/dated-tree.ts`
