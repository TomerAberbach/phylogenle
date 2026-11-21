import { CLOSENESS_CLASSES } from './closeness-classes.ts'
import { CLOSENESS_FLOORS } from '~/puzzle/closeness.ts'
import type { Closeness } from '~/puzzle/closeness.ts'
import { formatMya } from '~/puzzle/format.ts'

/** Each Closeness's color, from distant to close */
export const ClosenessScale = () => (
  <div aria-hidden className='flex gap-1'>
    {CLOSENESS_LEGEND.map(({ label, className }) => (
      <span key={label} className={`h-5.5 flex-1 rounded-md ${className}`} />
    ))}
  </div>
)

/** Each Closeness's color and the youngest Split age in it, from distant to close */
export const CLOSENESS_LEGEND = [
  ...CLOSENESS_FLOORS.map((floor, level) => ({
    label: level === 0 ? `${formatMya(floor)}+` : formatMya(floor),
    className: CLOSENESS_CLASSES[level as Closeness],
  })),
  {
    label: `<${formatMya(CLOSENESS_FLOORS.at(-1)!)} Mya`,
    className: CLOSENESS_CLASSES[CLOSENESS_FLOORS.length as Closeness],
  },
]
