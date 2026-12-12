import { href } from 'react-router'
import { PageMeta } from '~/components/ui/page-meta.tsx'
import { PageTitle } from '~/components/ui/page-title.tsx'
import { PlayTodayLink } from '~/components/ui/play-today-link.tsx'

const About = () => (
  <div className='flex flex-col gap-3.5 pt-4.5'>
    <PageTitle>About</PageTitle>
    <PageMeta
      title='About'
      description='How Phylogenle, a daily tree of life guessing game, works and where its tree, dates, names, and photos come from.'
      path={href(`/about`)}
    />
    <p>
      A daily puzzle on the tree of life. Each guess joins a{` `}
      <a href='https://en.wikipedia.org/wiki/Phylogenetic_tree'>
        phylogenetic tree
      </a>
      {` `}at the{` `}
      <a href='https://en.wikipedia.org/wiki/Most_recent_common_ancestor'>
        most recent common ancestor
      </a>
      {` `}it shares with the mystery{` `}
      <a href='https://en.wikipedia.org/wiki/Clade'>clade</a>. The tree is dated
      in millions of years.
    </p>
    <h2 className='mt-1 font-bold'>Where the data comes from</h2>
    <dl className='flex flex-col gap-3 text-sm'>
      {SOURCES.map(({ term, description }) => (
        <div key={term}>
          <dt className='font-semibold'>{term}</dt>
          <dd className='mt-0.5 text-muted'>{description}</dd>
        </div>
      ))}
    </dl>
    <PlayTodayLink />
  </div>
)
export default About

const SOURCES = [
  {
    term: `The tree and its dates`,
    description: (
      <>
        OneZoom’s fully dated tree of life, built from the Open Tree of Life
        {` `}(
        <a href='https://doi.org/10.5281/zenodo.19049120'>
          doi:10.5281/zenodo.19049120
        </a>
        ),{` `}
        <a href='https://creativecommons.org/licenses/by/4.0/'>CC BY 4.0</a>.
        Many dates are estimates.
      </>
    ),
  },
  {
    term: `Groups that aren’t clades, like conifers`,
    description: (
      <>
        Placed where their members best match, using the{` `}
        <a href='https://tree.opentreeoflife.org/about/taxonomy-version/ott3.7.3'>
          Open Tree Taxonomy
        </a>
        , CC0.
      </>
    ),
  },
  {
    term: `Names`,
    description: (
      <>
        Common and scientific names from{` `}
        <a href='https://www.wikidata.org/'>Wikidata</a>, CC0, ranked by how
        many Wikipedias cover each. Claude checked which names fit each clade.
      </>
    ),
  },
  {
    term: `Explanations and hints`,
    description: (
      <>
        Written by Claude from the introductions of{` `}
        <a href='https://en.wikipedia.org/'>Wikipedia</a> articles,{` `}
        <a href='https://creativecommons.org/licenses/by-sa/4.0/'>
          CC BY-SA 4.0
        </a>
        .
      </>
    ),
  },
  {
    term: `Photos`,
    description: (
      <>
        From <a href='https://commons.wikimedia.org/'>Wikimedia Commons</a>.
        Each photo links to its page, which credits its author and license. Your
        browser loads photos from Wikimedia, which sees your IP address.
      </>
    ),
  },
]
