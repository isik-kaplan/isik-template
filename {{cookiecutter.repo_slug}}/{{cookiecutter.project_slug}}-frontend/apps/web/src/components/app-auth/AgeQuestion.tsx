'use client'

import type React from 'react'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { useLanguage } from '@/lib/LanguageContext'
import { spelledOut } from '@/lib/age'
import { useAgeAnswer } from '@/lib/useAgeAnswer'

import { BirthDateField } from './BirthDateField'

export function AgeQuestion() {
  const { t } = useClientTranslation(['auth'])
  const language = useLanguage()
  const { birthDate, confirming, error, isSubmitting, change, ask, confirm, back } = useAgeAnswer()

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    ask()
  }

  if (confirming) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="text-sm font-medium">
          {t('auth:ageConfirm', { date: spelledOut(birthDate, language) })}
        </p>
        <Button disabled={isSubmitting} onClick={confirm}>
          {t('auth:ageConfirmYes')}
        </Button>
        <Button variant="outline" disabled={isSubmitting} onClick={back}>
          {t('auth:ageConfirmNo')}
        </Button>
      </div>
    )
  }

  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <BirthDateField error={error} onChange={change} />
      <Button type="submit">{t('auth:ageContinue')}</Button>
    </form>
  )
}
