<h1 align="center">
  phylogenle
</h1>

<div align="center">
  A daily tree of life guessing game.
</div>

<h3 align="center">
  <a href="https://phylogenle.com">Play at phylogenle.com</a>
</h3>

<div align="center">
  <a href="https://github.com/TomerAberbach/phylogenle/actions/workflows/ci.yml">
    <img src="https://github.com/TomerAberbach/phylogenle/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI" />
  </a>
  <a href="https://github.com/sponsors/TomerAberbach">
    <img src="https://img.shields.io/static/v1?label=Sponsor&message=%E2%9D%A4&logo=GitHub&color=%23fe8e86" alt="Sponsor" />
  </a>
</div>

<br />

<div align="center">
  <a href="https://phylogenle.com">
    <img src=".github/screenshot.png" width="450" alt="A game in progress. Flowering plants, crocodiles, and eagles branch off a dated tree, each closer to the mystery clade than the last. Eagles, the closest, split from it 62 million years ago." />
  </a>
</div>

## How to play

Each day there’s a mystery [clade](https://en.wikipedia.org/wiki/Clade), like
owls, roses, or mushrooms. A clade is an ancestor and all its descendants. Name
other clades to close in on it.

- **Guesses:** each guess joins a
  [phylogenetic tree](https://en.wikipedia.org/wiki/Phylogenetic_tree) at the
  [most recent common ancestor](https://en.wikipedia.org/wiki/Most_recent_common_ancestor)
  it shares with the mystery clade. The tree is dated in millions of years.
  Further right means more recent, so a closer relative
- **What counts:** only a closer relative than your best so far counts, or a
  clade inside the mystery clade. Guesses are unlimited, and some reveal a hint
- **Hard mode:** turn it on in Settings to play without hints. Every guess
  counts, even one that isn’t a closer relative
- **Past puzzles:** a new puzzle starts at midnight in your time zone. Play any
  puzzle you missed

## Where the data comes from

- **The tree and its dates:** OneZoom’s fully dated tree of life, built from the
  Open Tree of Life
  ([doi:10.5281/zenodo.19049120](https://doi.org/10.5281/zenodo.19049120)),
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Many dates are
  estimates
- **Groups that aren’t clades, like conifers:** placed where their members best
  match, using the
  [Open Tree Taxonomy](https://tree.opentreeoflife.org/about/taxonomy-version/ott3.7.3),
  CC0
- **Names:** common and scientific names from
  [Wikidata](https://www.wikidata.org/), CC0, ranked by how many Wikipedias
  cover each. Claude checked which names fit each clade
- **Explanations and hints:** written by Claude from the introductions of
  [Wikipedia](https://en.wikipedia.org/) articles,
  [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- **Photos:** from [Wikimedia Commons](https://commons.wikimedia.org/). Each
  photo links to its page, which credits its author and license

## Development

```sh
$ pnpm install

# Start the app on http://localhost:3000 with the test data, a small tree whose
# only answer is owls
$ GAME_DATA_PATH=e2e/fixtures/game.json pnpm dev

# Run everything CI runs. The end-to-end tests need a browser
$ pnpm exec playwright install chromium
$ pnpm check
```

The real game’s data is encrypted because it holds the answers of future
puzzles. With its key as `GAME_DATA_KEY` in `.env`, `pnpm dev` plays the real
game.

The steps in `scripts/`, run as `pnpm data:*`, build that data. See
[`CLAUDE.md`](CLAUDE.md) for how the project is laid out and how the steps fit
together, and [`glossary.md`](glossary.md) for its terms.

## Contributing

Stars are always welcome!

For bugs, feature requests, and wrong names, dates, or explanations,
[create an issue](https://github.com/TomerAberbach/phylogenle/issues/new).

## License

The code is [MIT](license) © [Tomer Aberbach](https://github.com/TomerAberbach).

The license excludes the data in `data/`, which is under
[its sources’ terms](#where-the-data-comes-from). The explanations in
`data/explanations.json` are based on Wikipedia, so they’re
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
