'use client'

import type React from 'react'
import { useState } from 'react'

import { EmptyState } from '@/components/app/EmptyState'
import { TextField } from '@/components/app/fields'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { useLanguage } from '@/lib/LanguageContext'
import { formatDay } from '@/lib/secondFactor'
import { usePageAct } from '@/lib/usePageAct'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

/** Asking people who already have an account for their birth date. Setting or raising the age asks none of them, so
 *  staff see here how many it would shut out, and choose the day. */
export function AskAgesForm({ asking, mayChange }: { asking: ApiType<'AgeAsking'>; mayChange: boolean }) {
  const { t } = useClientTranslation(['auth'])
  const language = useLanguage()
  const [day, setDay] = useState('')

  const { run, isRunning } = usePageAct('ages:ask', (api, chosen: string | null, { key }) => api.askAges(chosen, key), {
    said: () => ({ done: t('auth:askAgesSaved'), failed: t('auth:askAgesError') }),
  })

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    void run(day)
  }

  if (asking.people === 0) return <EmptyState>{t('auth:askAgesNone')}</EmptyState>
  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col items-start gap-4 p-4 text-sm">
      <p>{t('auth:askAgesPeople', { count: asking.people })}</p>
      {asking.day && <p className="font-medium">{t('auth:askAgesAsked', { date: formatDay(asking.day, language) })}</p>}
      {mayChange && (
        <>
          <TextField
            type="date"
            label={t('auth:askAgesDay')}
            hint={t('auth:askAgesDayHint')}
            required
            value={day}
            onValue={setDay}
          />
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={isRunning}>
              {t('auth:askAgesSave')}
            </Button>
            {asking.day && (
              <Button type="button" variant="outline" size="sm" disabled={isRunning} onClick={() => run(null)}>
                {t('auth:askAgesStop')}
              </Button>
            )}
          </div>
        </>
      )}
    </form>
  )
}
