# scripts

- Load the tree with `loadDatedTree` in `load-tree.ts`, never by parsing the
  file alone. The dated tree lost the labels of some clades, such as Carnivora,
  and has none for **Broken taxa** or for groups the taxonomy lacks, such as
  pinnipeds. The loader names lost clades at the common ancestor of their tips
  in the synthesis, places each Broken taxon at the node that best matches its
  members in the taxonomy, and names the clades of suggested names. It reports
  how many **Intruders** each lost clade and Broken taxon holds
- Many Wikidata items lack an OTT the tree has. Sharks' item has none, and
  penguins' has Spheniscidae's, though the tree names the node Sphenisciformes.
  `fetch-wikidata.ts` links items to nodes through the IDs the taxonomy and
  Wikidata share, such as NCBI's, when the item's scientific name is the taxon's
  or a synonym. It also links them through taxa whose members are all of a named
  node, and through items for a common name, which can hold the best-known
  article. Candidates pool the names of every item linked to their node
- Claude runs through `askClaude` in `claude.ts`, on the user's subscription
- Named nodes have Open Tree Taxonomy IDs, which Wikidata stores as P9157.
  Unnamed **Splits** matter too, because a **Split age** is often an unnamed
  node's age. Keep them with `induceSubtree` in `dated-tree.ts`
- Where Open Tree has a polytomy, the dated tree resolved it at random, and the
  resolving nodes' ages are interpolated
- Shared tree helpers, such as `findCommonAncestor` and `countTips`, are in
  `app/tree.ts`, since the game needs them too
