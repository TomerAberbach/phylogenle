import { SITE_URL } from '~/site.ts'

/** How search engines and link previews describe the page */
export const PageMeta = ({
  title,
  description,
  path,
}: {
  /** The page's name in a link preview, which shows the site's name separately */
  title: string
  description: string
  /** The page's canonical path, or null to keep it out of search results */
  path: string | null
}) => (
  <>
    <meta name='description' content={description} />
    <meta property='og:title' content={title} />
    <meta property='og:description' content={description} />
    {path === null ? (
      <meta name='robots' content='noindex' />
    ) : (
      <>
        <link rel='canonical' href={`${SITE_URL}${path}`} />
        <meta property='og:url' content={`${SITE_URL}${path}`} />
      </>
    )}
  </>
)
