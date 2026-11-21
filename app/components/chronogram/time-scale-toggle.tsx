import { ToggleButton, ToggleButtonGroup } from 'react-aria-components'
import type { TimeScale } from '~/components/chronogram/geological-zoom.ts'

const TIME_SCALES = [
  { id: `zoomed`, label: `Zoomed` },
  { id: `true`, label: `To scale` },
] as const

/** Switches the Chronogram between the zoomed and the true Time scale */
export const TimeScaleToggle = ({
  scale,
  onChange,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
}: {
  scale: TimeScale
  onChange: (scale: TimeScale) => void
  'aria-label'?: string
  'aria-labelledby'?: string
}) => (
  <ToggleButtonGroup
    aria-label={ariaLabel}
    aria-labelledby={ariaLabelledBy}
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
