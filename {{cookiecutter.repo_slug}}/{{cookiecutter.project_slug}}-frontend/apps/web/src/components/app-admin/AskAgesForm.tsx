'use client'

import { useRouter } from 'next/navigation'

import type React from 'react'
import { useId, useState } from 'react'

import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { useClientTranslation } from '@/i18n/client'
import { useLanguage } from '@/lib/LanguageContext'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import { useResumableAct } from '@/lib/pendingAct'
import { formatDay } from '@/lib/secondFactor'
import { useAPISubmit } from '@/lib/submit'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'

/** Asking people who already have an account for their birth date. Setting or raising the age asks none of them, so
 *  staff see here how many it would shut out, and choose the day. */
export function AskAgesForm({ asking, mayChange }: { asking: ApiType<'AgeAsking'>; mayChange: boolean }) {
  const { t } = useClientTranslation(['auth'])
  const language = useLanguage()
  const router = useRouter()
  const id = useId()
  const saving = useIdempotencyKey()
  const { isSubmitting, submit } = useAPISubmit()
  const [day, setDay] = useState('')

  const save = useResumableAct('ages:ask', (chosen: string | null) =>
    submit(() => createApi(apiOrigin()).askAges(chosen, saving.keyFor(chosen)), {
      failure: t('auth:askAgesError'),
      success: t('auth:askAgesSaved'),
      onSuccess: () => {
        saving.used()
        router.refresh()
      },
    })
  )

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    void save(day)
  }

  if (asking.people === 0) return <p className="p-4 text-sm">{t('auth:askAgesNone')}</p>
  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col items-start gap-4 p-4 text-sm">
      <p>{t('auth:askAgesPeople', { count: asking.people })}</p>
      {asking.day && <p className="font-medium">{t('auth:askAgesAsked', { date: formatDay(asking.day, language) })}</p>}
      {mayChange && (
        <>
          <div className="flex flex-col gap-2">
            <Label htmlFor={id}>{t('auth:askAgesDay')}</Label>
            <Input
              id={id}
              type="date"
              required
              aria-describedby={`${id}-hint`}
              value={day}
              onChange={(event) => setDay(event.target.value)}
            />
            <p id={`${id}-hint`} className="text-muted-foreground">
              {t('auth:askAgesDayHint')}
            </p>
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={isSubmitting}>
              {t('auth:askAgesSave')}
            </Button>
            {asking.day && (
              <Button type="button" variant="outline" size="sm" disabled={isSubmitting} onClick={() => save(null)}>
                {t('auth:askAgesStop')}
              </Button>
            )}
          </div>
        </>
      )}
    </form>
  )
}
