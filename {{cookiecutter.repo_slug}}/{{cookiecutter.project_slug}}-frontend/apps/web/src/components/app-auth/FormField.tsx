import type React from 'react'

import { FieldError, refusedBy } from '@/components/base/field-error'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

/** What a form hook holds, as far as showing it goes. */
export type ShownForm<Name extends string> = {
  formState: Record<Name, string>
  formErrors?: Partial<Record<Name | 'non_field_errors', string[]>>
  handleFormStateEvent: (name: Name) => (event: React.ChangeEvent<HTMLInputElement>) => void
}

/** One field of a form, labelled, with why it was refused under it. `control` is an input of another look. */
export function FormField<Name extends string>({
  form: { formState, formErrors, handleFormStateEvent },
  name,
  label,
  control: Control = Input,
  ...input
}: {
  form: ShownForm<Name>
  name: Name
  label: string
  control?: React.ComponentType<React.ComponentProps<typeof Input>>
} & Pick<React.ComponentProps<typeof Input>, 'type' | 'autoComplete' | 'readOnly' | 'className'>) {
  const errors = formErrors?.[name]
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={name}>{label}</Label>
      <Control
        id={name}
        name={name}
        {...input}
        value={formState[name]}
        onChange={handleFormStateEvent(name)}
        {...refusedBy(name, errors)}
      />
      <FieldError field={name}>{errors?.[0]}</FieldError>
    </div>
  )
}
