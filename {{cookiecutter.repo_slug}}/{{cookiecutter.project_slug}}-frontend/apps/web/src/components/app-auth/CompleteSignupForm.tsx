'use client'

import { Button } from '@/components/base/button'
import { FieldError } from '@/components/base/field-error'

import { useClientTranslation } from '@/i18n/client'
import { useCompleteSignup } from '@/lib/useCompleteSignup'

import { BirthDateField } from './BirthDateField'
import { FormField } from './FormField'
import { NameFields } from './NameFields'
import { PasswordInput } from './PasswordInput'
import { PhoneField } from './PhoneField'

export type CompleteSignupFormProps = {
  // Display only: the backend's pending sociallogin owns the email, whatever this form sends.
  email: string
  suggestedUsername?: string
  /** The shortest password the server takes, when it said. */
  minLength?: number | null
  /** The youngest age for an account, when the server asks for a birth date. */
  minimumAge?: number | null
}

export function CompleteSignupForm({ email, suggestedUsername = '', minLength, minimumAge }: CompleteSignupFormProps) {
  const { t } = useClientTranslation(['auth'])
  const { form, shown, age, handleSubmit, setFormState, isSubmitting } = useCompleteSignup({
    email,
    suggestedUsername,
    minLength,
    minimumAge,
  })
  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <p className="text-muted-foreground text-sm">{t('auth:completeSignupBody', { email })}</p>
      <NameFields shown={shown} values={form.formState} errors={form.formErrors} onChange={form.handleFormStateEvent} />
      <PhoneField
        value={form.formState.phone}
        error={form.formErrors?.phone?.[0]}
        onChange={form.handleFormStateEvent('phone')}
      />
      {age.asked && (
        <BirthDateField
          error={form.formErrors?.birth_date?.[0]}
          onChange={(birth_date) => setFormState((current) => ({ ...current, birth_date }))}
        />
      )}
      <FormField
        form={form}
        name="password"
        label={t('auth:completeSignupPasswordLabel')}
        control={PasswordInput}
        autoComplete="new-password"
      />
      <FieldError>{form.formErrors?.non_field_errors?.[0]}</FieldError>
      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {t('auth:completeSignupSubmit')}
      </Button>
    </form>
  )
}
