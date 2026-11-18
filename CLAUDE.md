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
pnpm data:download  # Download the pipeline's sources into data/raw/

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

Copy `.env.example` to `.env` before running the app. Read variables with
`requireEnv` from `app/env.server.ts`, which loads `.env` and fails with a
message naming the missing variable.

## Data pipeline

- The **Dated tree** is OneZoom's median fully dated tree (CC BY 4.0,
  https://doi.org/10.5281/zenodo.19049120), built from Open Tree synthesis 16.1.
  Credit it on the about page
- Named nodes carry Open Tree Taxonomy IDs, which Wikidata stores as P9157.
  Unnamed splits matter too, because a **Split age** is often an unnamed node's
  age. Keep them with `induceSubtree` in `scripts/dated-tree.ts`
- Where Open Tree has a polytomy, the dated tree resolved it at random, and the
  resolving nodes' ages are interpolated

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

- `*.test.ts` files run in Node and `*.test.tsx` files run in Chromium, both
  colocated with the code they test
