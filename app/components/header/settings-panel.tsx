import { useState } from 'react'
import { SwitchButton, SwitchField, Text } from 'react-aria-components'
import { TimeScaleToggle } from '../chronogram/time-scale-toggle.tsx'
import { loadSettings, storeSettings } from '~/player/settings.ts'
import type { Settings } from '~/player/settings.ts'
import type { Mode } from '~/puzzle/mode.ts'

/**
 * The player's settings, saved as they change. Hard mode is locked once the
 * open Puzzle has a Guess, and shows that Puzzle's mode
 */
export const SettingsPanel = ({
  lockedMode,
}: {
  /** The open Puzzle's mode, once its first Guess locks it */
  lockedMode: Mode | null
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
        isSelected={(lockedMode ?? settings.mode) === `hard`}
        isDisabled={lockedMode !== null}
        onChange={isSelected => {
          update({ mode: isSelected ? `hard` : `default` })
        }}
        className='flex flex-col gap-0.5 rounded-2xl border border-line p-3'
      >
        <SwitchButton className='group flex cursor-pointer items-center justify-between gap-3 font-bold outline-none data-disabled:cursor-default data-disabled:opacity-60'>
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
        <TimeScaleToggle
          aria-labelledby='time-axis-label'
          scale={settings.timeScale}
          onChange={timeScale => {
            update({ timeScale })
          }}
        />
      </div>
      <p className='text-sm text-muted'>Settings are saved on this device.</p>
    </div>
  )
}
