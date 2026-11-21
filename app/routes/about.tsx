import { Link } from 'react-aria-components'
import { href } from 'react-router'
import { PageTitle } from '~/components/page-title.tsx'

const About = () => (
  <div className='flex flex-col gap-4 leading-relaxed'>
    <PageTitle>About phylogenle</PageTitle>
    <p>
      Each day’s puzzle hides a clade of living things. Each guess shows how
      many millions of years ago it split from the hidden clade, by finding
      their most recent common ancestor on a dated tree of life.
    </p>
    <h2 className='text-lg font-bold'>Data</h2>
    <ul className='flex list-disc flex-col gap-2 pl-5'>
      <li>
        The tree and its dates are OneZoom’s fully dated tree of life, built
        from the Open Tree of Life: Duke et al., “Assembling a fully-dated
        complete tree of life”,{` `}
        <a href='https://doi.org/10.5281/zenodo.19049120'>
          doi.org/10.5281/zenodo.19049120
        </a>
        , licensed under{` `}
        <a href='https://creativecommons.org/licenses/by/4.0/'>CC BY 4.0</a>.
        Many dates are estimates, so treat them as approximate
      </li>
      <li>
        Groups the tree splits up, such as conifers, are placed using the{` `}
        <a href='https://tree.opentreeoflife.org/about/taxonomy-version/ott3.7.3'>
          Open Tree Taxonomy
        </a>
        , under CC0
      </li>
      <li>
        Common names, scientific names, and the choice of photos come from{` `}
        <a href='https://www.wikidata.org/'>Wikidata</a>, under CC0, and how
        well known each is from how many Wikipedias cover it. Claude checked
        which names fit each group and suggested names Wikidata lacks
      </li>
      <li>
        Photos come from{` `}
        <a href='https://commons.wikimedia.org/'>Wikimedia Commons</a>. Each
        photo links to its page there, which credits its author and license
      </li>
    </ul>
    <Link href={href(`/`)} className='font-medium'>
      Back to today’s puzzle
    </Link>
  </div>
)
export default About
