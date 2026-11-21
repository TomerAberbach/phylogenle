/** The page's heading and its tab title */
export const PageTitle = ({ children }: { children: string }) => (
  <>
    <title>{children}</title>
    <h1 className='text-2xl font-bold tracking-tight'>{children}</h1>
  </>
)
