# scripts

- Load the tree with `loadDatedTree` in `load-tree.ts`, never by parsing the
  file alone. The dated tree lost the labels of some clades, such as Carnivora,
  and has none for **Broken taxa**. The loader names both at the common ancestor
  of their tips, and reports how many **Intruders** each such node holds
- Named nodes have Open Tree Taxonomy IDs, which Wikidata stores as P9157.
  Unnamed **Splits** matter too, because a **Split age** is often an unnamed
  node's age. Keep them with `induceSubtree` in `dated-tree.ts`
- Where Open Tree has a polytomy, the dated tree resolved it at random, and the
  resolving nodes' ages are interpolated
- Shared tree helpers, such as `findCommonAncestor` and `countTips`, are in
  `app/tree.ts`, since the game needs them too
