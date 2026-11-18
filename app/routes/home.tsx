import { PageTitle } from '~/components/page-title.tsx'

const Home = () => (
  <div className='flex flex-col gap-2'>
    <PageTitle>phylogenle</PageTitle>
    <p className='text-muted'>
      Guess today’s clade. Each guess shows when it split from the answer.
    </p>
  </div>
)
export default Home
