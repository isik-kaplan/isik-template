'use client'

import { useRef, useState } from 'react'

import { CalendarDays, ChevronRight, Plus, X } from 'lucide-react'

import { Calendar } from '@/components/app/Calendar'
import { Popover, PopoverContent } from '@/components/base/popover'

import { useClientTranslation } from '@/i18n/client'
import { useLanguage } from '@/lib/LanguageContext'
import { useTimeZone } from '@/lib/TimeZoneContext'
import { cn } from '@/lib/utils'

import { dayIn, monthOf, written } from '@{{ cookiecutter.repo_slug }}/api'

const PART =
  'flex h-full cursor-pointer items-center gap-2 px-3 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'

/** One day, or from one to another: a single box, whose plus makes room for a second date and whose cross takes it
 *  away again. Neither date is any day, and the same twice is that day alone. */
export function DayPicker({
  from,
  until,
  onPick,
  daysWithSome,
}: {
  from: string
  until: string
  onPick: (from: string, until: string) => void
  /** Which days of a month to mark as having something. */
  daysWithSome?: (month: string) => Promise<string[]>
}) {
  const { t } = useClientTranslation(['auth'])
  const locale = useLanguage()
  const today = dayIn(useTimeZone())
  const box = useRef<HTMLDivElement>(null)
  // Which of the two the open calendar fills in.
  const [asking, setAsking] = useState<'first' | 'last' | null>(null)
  // Asked for a second date before there is a first.
  const [adding, setAdding] = useState(false)
  const [marked, setMarked] = useState<string[]>([])
  const range = adding || from !== until

  const name = (day: string) => (day === today ? t('auth:dayToday') : written(day, locale, { dateStyle: 'medium' }))
  // Where the calendar opens to fill in that one.
  const opensOn = (which: 'first' | 'last' | null) => (which === 'last' && until) || from || until || today

  // Only a hint, so an answer that fails is let go.
  const mark = (month: string) => void daysWithSome?.(month).then(setMarked, () => undefined)

  function ask(which: 'first' | 'last') {
    if (asking === which) return setAsking(null)
    mark(monthOf(opensOn(which)))
    setAsking(which)
  }

  function pick(day: string) {
    if (!range) {
      onPick(day, day)
      setAsking(null)
    } else if (asking === 'last') {
      // Either way round: the earlier of the two is the first.
      const [first, last] = [from, day].sort()
      onPick(first, last)
      setAdding(false)
      setAsking(null)
    } else {
      onPick(day, until < day ? '' : until)
      setAsking('last')
    }
  }

  function anyDay() {
    onPick('', '')
    setAdding(false)
    setAsking(null)
  }

  function addLast() {
    setAdding(true)
    if (from) onPick(from, '')
    ask(from ? 'last' : 'first')
  }

  function dropLast() {
    setAdding(false)
    setAsking(null)
    const only = from || until
    if (only) onPick(only, only)
  }

  const line = (which: 'first' | 'last') => asking === which && 'shadow-[inset_0_-2px_0_var(--primary)]'
  let hint = t('auth:dayPickerPickDay')
  if (range) hint = asking === 'last' ? t('auth:dayPickerPickLast') : t('auth:dayPickerPickFirst')

  return (
    <Popover
      open={asking !== null}
      // Told only to close: the box's own buttons open it, and say themselves what a press of theirs does.
      onOpenChange={() => setAsking(null)}
    >
      <div
        ref={box}
        role="group"
        aria-label={t('auth:dayPickerLabel')}
        className="flex h-9 w-fit items-center border border-input text-sm whitespace-nowrap dark:bg-input/30"
      >
        <button
          type="button"
          aria-expanded={asking === 'first'}
          onClick={() => ask('first')}
          className={cn(PART, line('first'))}
        >
          <CalendarDays aria-hidden="true" className="size-4 text-muted-foreground" />
          {from && name(from)}
          {!from && (range ? t('auth:dayPickerFrom') : t('auth:dayPickerAny'))}
        </button>
        {range && (
          <>
            <ChevronRight aria-hidden="true" className="size-3.5 text-muted-foreground" />
            <button
              type="button"
              aria-expanded={asking === 'last'}
              onClick={() => ask('last')}
              className={cn(PART, line('last'))}
            >
              {until ? name(until) : t('auth:dayPickerUntil')}
            </button>
          </>
        )}
        <span aria-hidden="true" className="h-5 w-px bg-border" />
        <button
          type="button"
          aria-label={range ? t('auth:dayPickerOneDay') : t('auth:dayPickerAddLast')}
          title={range ? t('auth:dayPickerOneDay') : t('auth:dayPickerAddLast')}
          onClick={range ? dropLast : addLast}
          className={cn(PART, 'px-2.5 text-muted-foreground')}
        >
          {range ? <X className="size-4" /> : <Plus className="size-4" />}
        </button>
      </div>
      <PopoverContent anchor={box} align="end" aria-label={t('auth:dayPickerPickDay')} className="w-76">
        <Calendar
          // Turned back to what it fills in, whenever that changes.
          key={asking}
          from={from}
          until={until}
          opensOn={opensOn(asking)}
          max={today}
          marked={marked}
          onMonth={mark}
          onPick={pick}
        />
        <div className="flex min-h-8 items-center justify-between text-sm text-muted-foreground">
          <span>{hint}</span>
          {(from || until) && (
            <button
              type="button"
              onClick={anyDay}
              className="cursor-pointer font-medium text-primary-ink underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t('auth:dayPickerAny')}
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
