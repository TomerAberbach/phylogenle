# phylogenle

A daily guessing game on the tree of life. Each **Puzzle** has one hidden
**Clade**. Every wrong **Guess** joins a chronogram at the age it split from the
answer, so the player closes in by guessing closer relatives.

## Planning docs

- [Mockups](https://claude.ai/artifact/NZZChVAKNS2pDTffcpdchy): G1 is the chosen
  design: the chronogram with geological zoom, the true-scale switch, and the
  closeness colors

## Project structure

```
phylogenle
├── server.ts   # Express entry point: middleware order, then Vite in development or the build in production
├── server/     # Express middleware: security headers, cross-origin checks, rate limits, request logs. Has its own CLAUDE.md
├── app/        # The React Router app. Has its own CLAUDE.md
├── scripts/    # The data pipeline, which turns the dated tree and Wikidata names into the game's data
├── data/       # Pipeline output. raw/ holds downloads and work/ holds intermediate files, both gitignored
├── test/       # Shared test helpers
└── e2e/        # Playwright tests against the production build
```

## Development

```sh
# Everything CI runs. Run before handing work back
pnpm check

pnpm dev        # Start the app on http://localhost:3000
pnpm start      # Serve the build
pnpm typecheck  # Generate route types, then run tsc
pnpm knip       # Find unused files, dependencies, and exports

# Run one test file
pnpm test --run server/security.test.ts
pnpm test:e2e e2e/shell.test.ts  # Builds first
```

CI runs each script that `pnpm check` runs, `check:static`, `check:test`, and
`test:e2e`, as its own parallel job. Add a new check to one of them, or add its
script to both `check` and the matrix in `.github/workflows/ci.yml`.

After a dependency changes, hard-reload the dev app (Cmd+Shift+R). The browser
keeps Vite's old prebundled chunks, so the page loads two copies of React and
never hydrates.

`pnpm dev` runs Node with `--conditions=development`, so Node and Vite load the
same copy of `react-router`.

The server reads `PORT` and `APP_URL`, which defaults to
`http://localhost:3000`. `fly.toml` sets the deployed `APP_URL`.

## Data pipeline

Run the steps in order. Each caches its output in `data/raw/` or `data/work/`,
both gitignored, and skips work it has done. `data/verdicts.json` and
`data/game/game.json` are committed.

```sh
pnpm data:download    # The dated tree, the synthesis tree, and its broken taxa
pnpm data:wikidata    # Common names and details of taxa, fetching only new ones
pnpm data:sitelinks   # How many Wikimedia sites cover each taxon
pnpm data:candidates  # Candidates, best known first
pnpm data:review      # Verdicts through `claude -p` on the subscription. Takes a count
pnpm data:game        # The game's data from the accepted Verdicts
```

- The **Dated tree** is OneZoom's median fully dated tree (CC BY 4.0,
  https://doi.org/10.5281/zenodo.19049120), built from Open Tree synthesis 16.1.
  Credit it on the about page
- Load the tree with `loadDatedTree` in `scripts/load-tree.ts`, never by parsing
  the file alone. The dated tree lost the labels of some clades, such as
  Carnivora, and has none for taxa the synthesis found non-monophyletic. The
  loader names both at the common ancestor of their tips, and reports how many
  intruders each such node holds
- Named nodes have Open Tree Taxonomy IDs, which Wikidata stores as P9157.
  Unnamed splits matter too, because a **Split age** is often an unnamed node's
  age. Keep them with `induceSubtree` in `scripts/dated-tree.ts`
- Where Open Tree has a polytomy, the dated tree resolved it at random, and the
  resolving nodes' ages are interpolated
- Popularity is Wikidata's sitelink count. Wikipedia's pageviews API throttles
  clients without an account too much to fetch views for every taxon

## Game rules

- Compute every **Split age** on the **Dated tree**. The **Guess pool** only
  decides which nodes a player may name
- Keep the **Answer** on the server. The client receives the chronogram with the
  answer hidden
- Show only what the player guessed. The chronogram never names a split or shows
  a clade the player didn't guess

## Conventions

- Use the terms in `glossary.md` exactly in identifiers, tests, docs, and commit
  descriptions. UI copy may use everyday phrasing, as the glossary describes
- Enforce every rule on the server. Hiding a control never replaces a check
- Use `jj`, not `git`

## Testing

- `*.test.ts` files run in Node, colocated with the code they test
