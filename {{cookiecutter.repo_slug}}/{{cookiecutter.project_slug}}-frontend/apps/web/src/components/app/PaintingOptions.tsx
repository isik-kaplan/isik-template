'use client'

import { useId } from 'react'
import type React from 'react'

import { BrushIcon } from 'lucide-react'

import { SettingsPanel, SettingsRows } from '@/components/app/SettingsPanel'
import { buttonVariants } from '@/components/base/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/base/popover'

import { PAINTINGS } from '@/config/paintings'
import { useClientTranslation } from '@/i18n/client'
import { usePaintings } from '@/lib/PaintingsContext'
import type { SeasonChoice } from '@/lib/paint/seasons'
import { SEASON_CHOICES } from '@/lib/paintings'
import { cn } from '@/lib/utils'

/** What a person may change about the paintings; `hints` says what each does, where there is room for it. */
function PaintingOptions({ hints = false }: { hints?: boolean }) {
  const { t } = useClientTranslation(['auth'])
  const { paintings, choose } = usePaintings()
  const id = useId()
  const seasons: Record<SeasonChoice, string> = {
    random: t('auth:paintingsSeasonRandom'),
    autumn: t('auth:paintingsSeasonAutumn'),
    spring: t('auth:paintingsSeasonSpring'),
    summer: t('auth:paintingsSeasonSummer'),
    dusk: t('auth:paintingsSeasonDusk'),
  }
  const option = (
    name: 'on' | 'season' | 'brush' | 'wash',
    label: string,
    hint: string,
    control: (tied: { id: string; 'aria-describedby'?: string; disabled: boolean }) => React.ReactNode
  ) => (
    <li className={cn('flex items-center justify-between gap-4', hints ? 'px-5 py-4' : 'min-h-11 px-4 py-2')}>
      <div className="flex min-w-0 flex-col gap-0.5">
        <label htmlFor={`${id}-${name}`} className="text-sm font-medium">
          {label}
        </label>
        {hints && (
          <span id={`${id}-${name}-hint`} className="text-sm text-muted-foreground">
            {hint}
          </span>
        )}
      </div>
      {control({
        id: `${id}-${name}`,
        'aria-describedby': hints ? `${id}-${name}-hint` : undefined,
        disabled: name !== 'on' && !paintings.on,
      })}
    </li>
  )
  const tick = (name: 'on' | 'brush' | 'wash', label: string, hint: string) =>
    option(name, label, hint, (tied) => (
      <input
        {...tied}
        type="checkbox"
        checked={paintings[name]}
        onChange={(event) => choose({ [name]: event.target.checked })}
      />
    ))
  return (
    <SettingsRows>
      {tick('on', t('auth:paintingsOn'), t('auth:paintingsOnHint'))}
      {option('season', t('auth:paintingsSeason'), t('auth:paintingsSeasonHint'), (tied) => (
        <select
          {...tied}
          value={paintings.season}
          onChange={(event) => choose({ season: event.target.value as SeasonChoice })}
          className="border border-border bg-background px-2 py-1 text-sm disabled:opacity-50"
        >
          {SEASON_CHOICES.map((season) => (
            <option key={season} value={season}>
              {seasons[season]}
            </option>
          ))}
        </select>
      ))}
      {tick('brush', t('auth:paintingsBrush'), t('auth:paintingsBrushHint'))}
      {tick('wash', t('auth:paintingsWash'), t('auth:paintingsWashHint'))}
    </SettingsRows>
  )
}

/** The brush in the top bar, with the choices under it. A phone has no room for it, and has them in the settings. */
export function PaintingsMenu() {
  const { t } = useClientTranslation(['auth'])
  if (!PAINTINGS.on) return null
  return (
    <Popover>
      <PopoverTrigger
        className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'max-sm:hidden')}
        aria-label={t('auth:paintingsOn')}
      >
        <BrushIcon className="size-4" />
      </PopoverTrigger>
      <PopoverContent align="end" className="p-0" aria-label={t('auth:paintingsOn')}>
        <PaintingOptions />
      </PopoverContent>
    </Popover>
  )
}

/** The same choices among the person's settings. */
export function PaintingsPanel() {
  const { t } = useClientTranslation(['auth'])
  if (!PAINTINGS.on) return null
  return (
    <SettingsPanel title={t('auth:paintingsOn')} description={t('auth:paintingsPanelHint')}>
      <PaintingOptions hints />
    </SettingsPanel>
  )
}
