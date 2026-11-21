import { useState } from 'react'
import {
  SwitchButton,
  SwitchField,
  Text,
  ToggleButton,
  ToggleButtonGroup,
} from 'react-aria-components'
import type { TimeScale } from '~/geological-zoom.ts'
import { loadSettings, storeSettings } from '~/settings.ts'
import type { Settings } from '~/settings.ts'

/**
 * The player's settings, saved as they change. Hard mode is locked once the
 * open Puzzle has a Guess, and shows that Puzzle's mode
 */
export const SettingsPanel = ({
  lockedHardMode,
}: {
  /** The open Puzzle's Hard mode, once its first Guess locks it */
  lockedHardMode: boolean | null
}) => {
  const [settings, setSettings] = useState(loadSettings)
  const update = (changes: Partial<Settings>) => {
    const next = { ...settings, ...changes }
    setSettings(next)
    storeSettings(next)
  }
  return (
    <div className='flex flex-col gap-3'>
      <SwitchField
        isSelected={lockedHardMode ?? settings.mode === `hard`}
        isDisabled={lockedHardMode !== null}
        onChange={isSelected => {
          update({ mode: isSelected ? `hard` : `default` })
        }}
        className='flex flex-col gap-0.5 rounded-2xl border border-line p-3'
      >
        <SwitchButton className='group flex items-center justify-between gap-3 font-bold outline-none data-disabled:opacity-60'>
          Hard mode
          <span className='flex h-7 w-11 shrink-0 items-center rounded-full bg-line p-1 transition-colors group-data-focus-visible:ring-2 group-data-focus-visible:ring-accent group-data-selected:bg-accent'>
            <span className='size-5 rounded-full bg-white shadow-sm transition-transform group-data-selected:translate-x-4' />
          </span>
        </SwitchButton>
        <Text slot='description' className='text-sm text-muted'>
          Every guess counts, even one that isn’t a closer relative. Turn it on
          before your first guess of the day.
        </Text>
      </SwitchField>
      <div className='flex items-center justify-between gap-3 rounded-2xl border border-line p-3'>
        <div className='flex flex-col gap-0.5'>
          <span id='time-axis-label' className='font-bold'>
            Time axis
          </span>
          <p className='text-sm text-muted'>How the tree starts each day.</p>
        </div>
        <ToggleButtonGroup
          aria-labelledby='time-axis-label'
          selectionMode='single'
          disallowEmptySelection
          selectedKeys={[settings.timeScale]}
          onSelectionChange={keys => {
            update({ timeScale: [...keys][0] as TimeScale })
          }}
          className='flex shrink-0 rounded-xl bg-era p-0.5'
        >
          {(
            [
              [`zoomed`, `Zoomed`],
              [`true`, `To scale`],
            ] as const
          ).map(([id, label]) => (
            <ToggleButton
              key={id}
              id={id}
              className='min-h-8 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap text-ink outline-none data-focus-visible:ring-2 data-focus-visible:ring-accent data-selected:bg-white data-selected:shadow-sm'
            >
              {label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </div>
      <p className='text-sm text-muted'>Settings are saved on this device.</p>
    </div>
  )
}
