'use client'

import { useState } from 'react'

import { CalendarDays } from 'lucide-react'

import { Calendar } from '@/components/app/Calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/base/popover'

import { useClientTranslation } from '@/i18n/client'
import { useLanguage } from '@/lib/LanguageContext'

import { written } from '@{{ cookiecutter.repo_slug }}/api'

/** A form's field for one day, from `min` to `max`. */
export function DayField({
  label,
  value,
  min,
  max,
  onPick,
}: {
  label: string
  value: string
  min: string
  max?: string
  onPick: (day: string) => void
}) {
  const { t } = useClientTranslation(['auth'])
  const locale = useLanguage()
  const [open, setOpen] = useState(false)
  const said = value ? written(value, locale, { dateStyle: 'long' }) : t('auth:dayPickerPickDay')

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={`${label}: ${said}`}
        className="flex h-9 w-full cursor-pointer items-center gap-2 border border-input px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring dark:bg-input/30"
      >
        <CalendarDays aria-hidden="true" className="size-4 text-muted-foreground" />
        {said}
      </PopoverTrigger>
      <PopoverContent align="start" aria-label={label} className="w-76">
        <Calendar
          from={value}
          until={value}
          opensOn={value || min}
          min={min}
          max={max}
          onPick={(day) => {
            onPick(day)
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
