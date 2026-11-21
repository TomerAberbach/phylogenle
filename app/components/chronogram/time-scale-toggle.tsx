import { ToggleButton, ToggleButtonGroup } from 'react-aria-components'
import type { TimeScale } from '~/puzzle/time-scale.ts'

const TIME_SCALES = [
  { id: `zoomed`, label: `Zoomed` },
  { id: `true`, label: `To scale` },
] as const

/** The toggle's accessible name: its own text, or the ID of a visible label */
type ToggleLabel =
  | { 'aria-label': string; 'aria-labelledby'?: never }
  | { 'aria-labelledby': string; 'aria-label'?: never }

/** Switches the Chronogram between the zoomed and the true Time scale */
export const TimeScaleToggle = ({
  scale,
  onChange,
  ...label
}: {
  scale: TimeScale
  onChange: (scale: TimeScale) => void
} & ToggleLabel) => (
  <ToggleButtonGroup
    {...label}
    selectionMode='single'
    disallowEmptySelection
    selectedKeys={[scale]}
    onSelectionChange={keys => {
      onChange([...keys][0] as TimeScale)
    }}
    className='flex shrink-0 rounded-xl bg-era p-0.5'
  >
    {TIME_SCALES.map(({ id, label }) => (
      <ToggleButton
        key={id}
        id={id}
        className='h-8 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap text-ink outline-none data-focus-visible:ring-2 data-focus-visible:ring-accent data-selected:bg-white data-selected:shadow-sm'
      >
        {label}
      </ToggleButton>
    ))}
  </ToggleButtonGroup>
)
