import { Link } from 'react-aria-components'
import { href } from 'react-router'
import { CLOSENESS_BACKGROUNDS } from '../ui/closeness-classes.ts'
import { CLOSENESS_FLOORS } from '~/puzzle/closeness.ts'
import type { Closeness } from '~/puzzle/closeness.ts'
import { formatMya } from '~/puzzle/format.ts'

export const HowToPlay = () => (
  <div className='flex flex-col gap-3.5'>
    <p>
      Each day there’s a mystery{` `}
      <a href='https://en.wikipedia.org/wiki/Clade'>clade</a>, like owls, roses,
      or mushrooms. A clade is an ancestor and all its descendants. Name other
      clades to close in on it.
    </p>
    <div className='flex items-center gap-2.5 rounded-2xl bg-paper p-3'>
      <AncestorDiagram />
      <p className='text-sm'>
        Each dot is a{` `}
        <strong>
          <a href='https://en.wikipedia.org/wiki/Most_recent_common_ancestor'>
            most recent common ancestor
          </a>
        </strong>
        : where a guess’s branch meets the mystery clade’s. Further right means
        more recent. A guess that holds the mystery clade joins at its own
        ancestor, so its number is that group’s age.
      </p>
    </div>
    <div className='flex flex-col gap-1.5'>
      <h3 className='font-bold'>Colors</h3>
      <ClosenessScale />
      <div className='flex justify-between font-mono text-2xs text-muted'>
        {CLOSENESS_LEGEND.map(({ label }) => (
          <span key={label}>{label}</span>
        ))}
      </div>
    </div>
    <div className='flex flex-col gap-1'>
      <h3 className='font-bold'>Zoomed or to scale</h3>
      <p className='text-sm text-muted'>
        The columns are eras and periods of the{` `}
        <a href='https://en.wikipedia.org/wiki/Geologic_time_scale'>
          geologic time scale
        </a>
        . Zoomed widens the stretches of time where your guesses’ ancestors
        lived, so ancestors that lived close together stay apart. To scale draws
        every million years the same width.
      </p>
    </div>
    <div className='flex flex-col gap-1'>
      <h3 className='font-bold'>What you can guess</h3>
      <p className='text-sm text-muted'>
        Common names, like <strong>sharks</strong>, or scientific ones, like
        {` `}
        <strong>Selachimorpha</strong>. Only a closer relative than your best so
        far counts, or a clade inside the mystery clade, unless you turn on Hard
        mode in Settings. Guesses are unlimited, and a new puzzle starts at
        midnight in your time zone.
      </p>
    </div>
    <Link href={href(`/about`)} className='text-sm font-semibold'>
      Where the data comes from
    </Link>
  </div>
)

/** Two guesses' branches meeting the mystery clade's at their ancestors */
const AncestorDiagram = () => (
  <svg
    aria-hidden
    width='110'
    height='74'
    viewBox='0 0 110 74'
    fill='none'
    className='shrink-0'
  >
    <path
      d='M4 22H30V12H64M30 22V40H48M48 40V30H64M48 40V58H64'
      className='stroke-accent'
      strokeWidth='2.5'
    />
    <path d='M30 12H64M48 30H64' className='stroke-muted' strokeWidth='2' />
    <circle cx='30' cy='22' r='3.5' className='fill-ink' />
    <circle cx='48' cy='40' r='3.5' className='fill-ink' />
    <rect
      x='66'
      y='5'
      width='40'
      height='14'
      rx='4'
      className='fill-closeness-1'
    />
    <rect
      x='66'
      y='23'
      width='40'
      height='14'
      rx='4'
      className='fill-closeness-3'
    />
    <rect
      x='66'
      y='51'
      width='40'
      height='14'
      rx='4'
      strokeDasharray='3 2'
      className='fill-accent-soft stroke-accent'
    />
  </svg>
)

/** Each Closeness's color, from distant to close */
export const ClosenessScale = () => (
  <div aria-hidden className='flex gap-1'>
    {CLOSENESS_LEGEND.map(({ label, className }) => (
      <span key={label} className={`h-5.5 flex-1 rounded-md ${className}`} />
    ))}
  </div>
)

/** Each Closeness's color and the youngest Split age in it, from distant to close */
const CLOSENESS_LEGEND = [
  ...CLOSENESS_FLOORS.map((floor, level) => ({
    label: level === 0 ? `${formatMya(floor)}+` : formatMya(floor),
    className: CLOSENESS_BACKGROUNDS[level as Closeness],
  })),
  {
    label: `<${formatMya(CLOSENESS_FLOORS.at(-1)!)} Mya`,
    className: CLOSENESS_BACKGROUNDS[CLOSENESS_FLOORS.length as Closeness],
  },
]
