import monoFont from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2?url'
import monoMediumFont from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2?url'
import bodyFont from '@fontsource/space-grotesk/files/space-grotesk-latin-400-normal.woff2?url'
import mediumFont from '@fontsource/space-grotesk/files/space-grotesk-latin-500-normal.woff2?url'
import boldFont from '@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff2?url'
import type { ReactNode } from 'react'
import { RouterProvider } from 'react-aria-components'
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useHref,
  useMatches,
  useNavigate,
} from 'react-router'
import { TIME_ZONE_SCRIPT } from '../server/time-zone-script.ts'
import type { Route } from './+types/root.ts'
import stylesheet from './app.css?url'
import { SiteHeader } from './components/header/site-header.tsx'
import { PageTitle } from './components/ui/page-title.tsx'
import { PlayTodayLink } from './components/ui/play-today-link.tsx'
import { SITE_NAME, SITE_URL } from './site.ts'

export const links: Route.LinksFunction = () => [
  { rel: `stylesheet`, href: stylesheet },
  { rel: `icon`, href: `/favicon.ico`, sizes: `48x48` },
  { rel: `icon`, href: `/icon.svg`, type: `image/svg+xml`, sizes: `any` },
  { rel: `apple-touch-icon`, href: `/apple-touch-icon.png` },
  { rel: `manifest`, href: `/manifest.webmanifest` },
  // Every font the first paint uses, so none swaps in after it. A swap
  // reflows the text, which can resize the tree across a container query's
  // threshold, such as the one that shows its column names
  ...[bodyFont, mediumFont, boldFont, monoFont, monoMediumFont].map(href => ({
    rel: `preload`,
    href,
    as: `font`,
    type: `font/woff2`,
    crossOrigin: `anonymous` as const,
  })),
]

export const Layout = ({ children }: { children: ReactNode }) => {
  const navigate = useNavigate()
  const fillsScreen = useFillsScreen()
  return (
    // Browser extensions add attributes to <html> before hydration
    <html lang='en' suppressHydrationWarning>
      <head>
        <meta charSet='utf-8' />
        <script dangerouslySetInnerHTML={{ __html: TIME_ZONE_SCRIPT }} />
        {/* A phone's keyboard shrinks the page, so the guess box stays above it */}
        <meta
          name='viewport'
          content='width=device-width, initial-scale=1, interactive-widget=resizes-content'
        />
        <meta name='theme-color' content='#f7f6f2' />
        <meta property='og:site_name' content={SITE_NAME} />
        <meta property='og:type' content='website' />
        <meta property='og:image' content={`${SITE_URL}/og.png`} />
        <meta property='og:image:width' content='1200' />
        <meta property='og:image:height' content='630' />
        <meta
          property='og:image:alt'
          content='A tree of life where a mystery clade’s closest relative is lions, then sharks, then roses'
        />
        <meta name='twitter:card' content='summary_large_image' />
        <Meta />
        {/* Stylesheets need no nonce. An empty one stops Links from using the
            router's, which only the server has, so hydration would mismatch.
            See https://github.com/remix-run/react-router/issues/15603 */}
        <Links nonce='' />
      </head>
      {/* At least the screen's height, and taller when the content is, such as
          above a phone's keyboard, so the bottom padding stays below it */}
      <body className='flex min-h-dvh flex-col'>
        {/* React Aria links navigate through the router */}
        <RouterProvider
          navigate={(href, options) => void navigate(href, options)}
          useHref={useLinkHref}
        >
          <div
            className={`mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col px-4 pt-2 ${fillsScreen ? `pb-2.5` : `pb-6`}`}
          >
            <SiteHeader />
            <main className='flex min-h-0 flex-1 flex-col'>{children}</main>
          </div>
        </RouterProvider>
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  )
}

/** Resolves a link within the app, and leaves one to another site as it is */
const useLinkHref = (to: string): string => {
  const href = useHref(to)
  return URL.canParse(to) ? to : href
}

const App = () => <Outlet />
export default App

export const ErrorBoundary = ({ error }: Route.ErrorBoundaryProps) =>
  isRouteErrorResponse(error) && error.status === 404 ? (
    <div className='flex flex-col gap-3 pt-10'>
      <title>{`Page not found | ${SITE_NAME}`}</title>
      <span className='font-mono text-sm text-muted'>404</span>
      <h1 className='text-2xl font-bold'>This branch leads nowhere</h1>
      <p className='text-muted'>
        This page is like “fish”: everyone talks about it, but{` `}
        <a href='https://en.wikipedia.org/wiki/Paraphyly'>it isn’t a clade</a>.
      </p>
      <PlayTodayLink />
    </div>
  ) : (
    <div className='flex flex-col gap-3 pt-10'>
      <PageTitle>Something went wrong</PageTitle>
      <PlayTodayLink />
      {import.meta.env.DEV && error instanceof Error ? (
        <pre className='overflow-x-auto'>
          <code>{error.stack}</code>
        </pre>
      ) : null}
    </div>
  )

/** Whether a matched route's `handle` sets `fillsScreen` */
const useFillsScreen = (): boolean =>
  useMatches().some(
    ({ handle }) =>
      typeof handle === `object` &&
      handle !== null &&
      `fillsScreen` in handle &&
      handle.fillsScreen === true,
  )
