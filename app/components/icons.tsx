/**
 * Stroke icons drawn in the text color. Decorative, so labels go on their
 * buttons and links
 */
const Icon = ({ children }: { children: React.ReactNode }) => (
  <svg
    aria-hidden
    width='22'
    height='22'
    viewBox='0 0 24 24'
    fill='none'
    stroke='currentColor'
    strokeWidth='1.8'
    strokeLinecap='round'
    strokeLinejoin='round'
  >
    {children}
  </svg>
)

export const CalendarIcon = () => (
  <Icon>
    <rect x='3' y='4' width='18' height='18' rx='2' />
    <path d='M16 2v4M8 2v4M3 10h18' />
  </Icon>
)

export const StatsIcon = () => (
  <Icon>
    <path d='M3 3v18h18M7 16v-4M12 16V8M17 16v-7' />
  </Icon>
)

export const HelpIcon = () => (
  <Icon>
    <circle cx='12' cy='12' r='10' />
    <path d='M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01' />
  </Icon>
)

export const SettingsIcon = () => (
  <Icon>
    <path d='M4 7h9M17 7h3M4 17h3M11 17h9' />
    <circle cx='15' cy='7' r='2' />
    <circle cx='9' cy='17' r='2' />
  </Icon>
)
