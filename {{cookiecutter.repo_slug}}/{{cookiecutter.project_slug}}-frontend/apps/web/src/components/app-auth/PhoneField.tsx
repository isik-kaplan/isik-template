'use client'

import type React from 'react'

import { FieldError, refusedBy } from '@/components/base/field-error'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { phoneRequirement } from '@/config/phone'
import { useClientTranslation } from '@/i18n/client'
import type { Translate } from '@/i18n/config'
import { E164 } from '@/lib/phone'

import { z } from 'zod'

/** Required, optional, or never shown and so always empty, as the project's phone option says. */
export function phoneSchema(t: Translate) {
  const phone = z.string().regex(E164, t('auth:validationPhoneInvalid'))
  return phoneRequirement() === 'required' ? phone : phone.or(z.literal(''))
}

/** Only what the form should send: an empty optional number is no number. */
export function phoneOf(value: { phone: string }) {
  return value.phone ? { phone: value.phone } : {}
}

export type PhoneFieldProps = {
  value: string
  error?: string
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void
}

export function PhoneField({ value, error, onChange }: PhoneFieldProps) {
  const { t } = useClientTranslation(['auth'])
  if (phoneRequirement() === 'none') return null
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="phone">
        {phoneRequirement() === 'required' ? t('auth:signupPhoneLabel') : t('auth:signupPhoneOptionalLabel')}
      </Label>
      <Input
        id="phone"
        name="phone"
        type="tel"
        autoComplete="tel"
        placeholder="+14155550123"
        value={value}
        onChange={onChange}
        {...refusedBy('phone', error, 'phone-hint')}
      />
      <p id="phone-hint" className="text-muted-foreground text-xs">
        {t('auth:phoneHint')}
      </p>
      <FieldError field="phone">{error}</FieldError>
    </div>
  )
}
