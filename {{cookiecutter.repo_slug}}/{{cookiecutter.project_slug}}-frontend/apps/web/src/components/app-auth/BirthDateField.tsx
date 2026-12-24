'use client'

import { useId, useState } from 'react'

import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { useLanguage } from '@/lib/LanguageContext'
import { type DatePart, birthDateOf, datePartOrder } from '@/lib/age'

const AUTOCOMPLETE: Record<DatePart, string> = { day: 'bday-day', month: 'bday-month', year: 'bday-year' }

/** Three fields rather than a date picker: a birth date is typed faster than it is found, any keyboard and screen
 *  reader can do it, and none starts at a date of its own. */
export function BirthDateField({ error, onChange }: { error?: string; onChange: (birthDate: string) => void }) {
  const { t } = useClientTranslation(['auth'])
  const language = useLanguage()
  const id = useId()
  const [parts, setParts] = useState<Partial<Record<DatePart, string>>>({})
  const labels: Record<DatePart, string> = {
    day: t('auth:birthDateDay'),
    month: t('auth:birthDateMonth'),
    year: t('auth:birthDateYear'),
  }

  function change(part: DatePart, value: string) {
    const next = { ...parts, [part]: value.trim() }
    setParts(next)
    onChange(birthDateOf(next))
  }

  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={error ? `${id}-hint ${id}-error` : `${id}-hint`}>
      <legend className="mb-2 text-sm leading-none font-medium">{t('auth:birthDateLegend')}</legend>
      <p id={`${id}-hint`} className="text-muted-foreground text-xs">
        {t('auth:birthDateHint')}
      </p>
      <div className="flex gap-3">
        {datePartOrder(language).map((part) => (
          <div key={part} className="flex min-w-0 flex-1 flex-col gap-2">
            <Label htmlFor={`${id}-${part}`} className="font-normal">
              {labels[part]}
            </Label>
            <Input
              id={`${id}-${part}`}
              inputMode="numeric"
              autoComplete={AUTOCOMPLETE[part]}
              maxLength={part === 'year' ? 4 : 2}
              aria-invalid={Boolean(error)}
              value={parts[part] ?? ''}
              onChange={(event) => change(part, event.target.value)}
            />
          </div>
        ))}
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </fieldset>
  )
}
