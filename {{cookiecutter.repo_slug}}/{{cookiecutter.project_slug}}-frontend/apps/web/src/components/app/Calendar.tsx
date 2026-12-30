'use client'

import { useState } from 'react'

import { ChevronLeft, ChevronRight } from 'lucide-react'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { useLanguage } from '@/lib/LanguageContext'
import { useTimeZone } from '@/lib/TimeZoneContext'
import { cn } from '@/lib/utils'

import { dayIn, daysOf, monthAfter, monthOf, weekdays, written } from '@{{ cookiecutter.repo_slug }}/api'

/** A month of days to pick one from. */
export function Calendar({
  from,
  until,
  opensOn,
  min = '',
  max = '9999-12-31',
  marked = [],
  onMonth,
  onPick,
}: {
  /** What is picked already: the same day twice is that day alone. */
  from: string
  until: string
  opensOn: string
  min?: string
  max?: string
  /** Days with something on them. */
  marked?: string[]
  /** Told of each month turned to. */
  onMonth?: (month: string) => void
  onPick: (day: string) => void
}) {
  const { t } = useClientTranslation(['auth'])
  const locale = useLanguage()
  const today = dayIn(useTimeZone())
  const [month, setMonth] = useState(monthOf(opensOn))
  const { days, before } = daysOf(month)

  const turn = (by: number) => {
    const to = monthAfter(month, by)
    onMonth?.(to)
    setMonth(to)
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('auth:calendarPreviousMonth')}
          disabled={month <= monthOf(min)}
          onClick={() => turn(-1)}
        >
          <ChevronLeft />
        </Button>
        <span aria-live="polite" className="text-sm font-semibold">
          {written(`${month}-01`, locale, { month: 'long', year: 'numeric' })}
        </span>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('auth:calendarNextMonth')}
          disabled={month >= monthOf(max)}
          onClick={() => turn(1)}
        >
          <ChevronRight />
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {weekdays(locale).map((name) => (
          <span key={name} aria-hidden="true" className="py-1 text-center text-xs text-muted-foreground">
            {name}
          </span>
        ))}
        {days.map((day, index) => {
          const edge = day === from || day === until
          const inside = from !== '' && day > from && day < until
          const has = marked.includes(day)
          const name = written(day, locale, { dateStyle: 'long' })
          return (
            <button
              key={day}
              type="button"
              style={index === 0 ? { gridColumnStart: before + 1 } : undefined}
              aria-label={has ? t('auth:calendarDayHasSome', { day: name }) : name}
              aria-pressed={edge}
              aria-current={day === today ? 'date' : undefined}
              disabled={day < min || day > max}
              onClick={() => onPick(day)}
              className={cn(
                'flex h-9 cursor-pointer flex-col items-center justify-center gap-0.5 border border-transparent text-sm tabular-nums outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40',
                day === today && 'border-input',
                inside && 'bg-primary/15',
                edge && 'bg-primary text-primary-foreground hover:bg-primary/90'
              )}
            >
              {index + 1}
              <span className={cn('size-1 rounded-full', has && (edge ? 'bg-primary-foreground' : 'bg-primary'))} />
            </button>
          )
        })}
      </div>
    </div>
  )
}
