'use client'

import { Button } from '@/components/base/button'
import { FieldError } from '@/components/base/field-error'

import { useClientTranslation } from '@/i18n/client'
import { useSignup } from '@/lib/useSignup'

import { BirthDateField } from './BirthDateField'
import { FormField } from './FormField'
import { NameFields } from './NameFields'
import { PasswordInput } from './PasswordInput'
import { PhoneField } from './PhoneField'

export type SignupFormProps = {
  /** The shortest password the server takes, when it said. */
  minLength?: number | null
  /** The youngest age for an account, when the server asks for a birth date. */
  minimumAge?: number | null
  /** The only address this signup takes, when there is one. */
  fixedEmail?: string
}

export function SignupForm({ minLength, minimumAge, fixedEmail }: SignupFormProps) {
  const { t } = useClientTranslation(['auth'])
  const { form, shown, age, handleSubmit, setFormState, isSubmitting } = useSignup({
    minLength,
    minimumAge,
    fixedEmail,
  })
  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4">
      <NameFields shown={shown} values={form.formState} errors={form.formErrors} onChange={form.handleFormStateEvent} />
      <FormField
        form={form}
        name="email"
        label={t('auth:signupEmailLabel')}
        type="email"
        autoComplete="email"
        readOnly={fixedEmail !== undefined}
        className="read-only:bg-muted"
      />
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
        label={t('auth:signupPasswordLabel')}
        control={PasswordInput}
        autoComplete="new-password"
      />
      <FieldError>{form.formErrors?.non_field_errors?.[0]}</FieldError>
      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {t('auth:signupSubmit')}
      </Button>
    </form>
  )
}
