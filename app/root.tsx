import bodyFont from '@fontsource/space-grotesk/files/space-grotesk-latin-400-normal.woff2?url'
import type { ReactNode } from 'react'
import { RouterProvider } from 'react-aria-components'
import {
  href,
  isRouteErrorResponse,
  Link,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useHref,
  useNavigate,
} from 'react-router'
import type { Route } from './+types/root.ts'
import stylesheet from './app.css?url'
import { PageTitle } from './components/page-title.tsx'
import { SiteHeader } from './components/site-header.tsx'

export const links: Route.LinksFunction = () => [
  { rel: `stylesheet`, href: stylesheet },
  // Every page's first paint uses it, so it loads alongside the stylesheet
  {
    rel: `preload`,
    href: bodyFont,
    as: `font`,
    type: `font/woff2`,
    crossOrigin: `anonymous` as const,
  },
]

export const Layout = ({ children }: { children: ReactNode }) => {
  const navigate = useNavigate()
  return (
    // Browser extensions add attributes to <html> before hydration
    <html lang='en' suppressHydrationWarning>
      <head>
        <meta charSet='utf-8' />
        <meta name='viewport' content='width=device-width, initial-scale=1' />
        <Meta />
        {/* Stylesheets need no nonce. An empty one stops Links from using the
            router's, which only the server has, so hydration would mismatch.
            See https://github.com/remix-run/react-router/issues/15603 */}
        <Links nonce='' />
      </head>
      <body className='flex min-h-screen flex-col'>
        {/* React Aria links navigate through the router */}
        <RouterProvider
          navigate={(href, options) => void navigate(href, options)}
          useHref={useHref}
        >
          <div className='mx-auto flex w-full max-w-xl flex-1 flex-col px-4 pt-2 pb-6'>
            <SiteHeader />
            <main className='flex flex-1 flex-col'>{children}</main>
          </div>
        </RouterProvider>
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  )
}

const App = () => <Outlet />
export default App

export const ErrorBoundary = ({ error }: Route.ErrorBoundaryProps) => {
  const heading =
    isRouteErrorResponse(error) && error.status === 404
      ? `Page not found`
      : `Something went wrong`
  return (
    <div className='flex flex-col gap-4'>
      <PageTitle>{heading}</PageTitle>
      <Link to={href(`/`)} className='font-medium'>
        Go to today’s puzzle
      </Link>
      {import.meta.env.DEV && error instanceof Error ? (
        <pre className='overflow-x-auto'>
          <code>{error.stack}</code>
        </pre>
      ) : null}
    </div>
  )
}
