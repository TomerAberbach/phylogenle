import type { ReactNode } from 'react'

export const CalendarIcon = () => (
  <Icon>
    <rect x='3.5' y='5' width='17' height='15.5' rx='2' />
    <path d='M3.5 10h17M8 3v4M16 3v4' />
  </Icon>
)

export const StatsIcon = () => (
  <Icon>
    <path d='M5 20V11M12 20V5M19 20v-6' />
  </Icon>
)

export const HelpIcon = () => (
  <Icon>
    <circle cx='12' cy='12' r='8.5' />
    <path d='M9.6 9.4a2.5 2.5 0 0 1 4.8 1c0 1.7-2.4 2.2-2.4 3.6M12 17.2h.01' />
  </Icon>
)

export const SettingsIcon = () => (
  <Icon>
    <path d='M4 7h9M17 7h3M4 17h3M11 17h9' />
    <circle cx='15' cy='7' r='2' />
    <circle cx='9' cy='17' r='2' />
  </Icon>
)

export const CloseIcon = () => (
  <Icon size={18} strokeWidth={2.2}>
    <path d='M6 6l12 12M18 6L6 18' />
  </Icon>
)

export const ArrowRightIcon = ({
  size = 14,
  strokeWidth = 2.4,
}: {
  size?: number
  strokeWidth?: number
}) => (
  <Icon size={size} strokeWidth={strokeWidth}>
    <path d='M5 12h14M13 6l6 6-6 6' />
  </Icon>
)

export const ExternalLinkIcon = () => (
  <Icon size={16} strokeWidth={2.2}>
    <path d='M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5' />
  </Icon>
)

export const ShareIcon = () => (
  <Icon size={18} strokeWidth={2}>
    <path d='M12 15V4M8 8l4-4 4 4M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6' />
  </Icon>
)

export const CheckIcon = () => (
  <Icon size={18} strokeWidth={2.2}>
    <path d='M5 12.5l4.5 4.5L19 7.5' />
  </Icon>
)

export const ChevronRightIcon = () => (
  <Icon size={18} strokeWidth={2}>
    <path d='M9 6l6 6-6 6' />
  </Icon>
)

export const LightbulbIcon = () => (
  <Icon>
    <path d='M9 18h6M10 21h4M12 3a6.5 6.5 0 0 0-4 11.6V15h8v-.4A6.5 6.5 0 0 0 12 3z' />
  </Icon>
)

export const AlertIcon = () => (
  <Icon size={28}>
    <circle cx='12' cy='12' r='9' />
    <path d='M12 8v5M12 16.5h.01' />
  </Icon>
)

/**
 * Stroke icons drawn in the text color. Decorative, so labels go on their
 * buttons and links
 */
const Icon = ({
  size = 20,
  strokeWidth = 1.8,
  children,
}: {
  size?: number
  strokeWidth?: number
  children: ReactNode
}) => (
  <svg
    aria-hidden
    width={size}
    height={size}
    viewBox='0 0 24 24'
    fill='none'
    stroke='currentColor'
    strokeWidth={strokeWidth}
    strokeLinecap='round'
    strokeLinejoin='round'
  >
    {children}
  </svg>
)
