import { SITE_NAME } from '~/site.ts'

/** The page's heading and its tab title */
export const PageTitle = ({ children }: { children: string }) => (
  <>
    <title>{`${children} | ${SITE_NAME}`}</title>
    <h1 className='text-xl font-bold'>{children}</h1>
  </>
)
