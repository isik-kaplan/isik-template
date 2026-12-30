'use client'

import type React from 'react'
import { useId } from 'react'

import { FIELD_CLASS } from '@/components/app-applications/fieldClass'
import { ConfirmButton } from '@/components/app/ConfirmButton'
import { Button } from '@/components/base/button'
import { Input } from '@/components/base/input'
import { Label } from '@/components/base/label'

import { cn } from '@/lib/utils'

type Labelled = { id?: string; label: string; hint?: string; fieldClassName?: string }
type Typed = { value: string; onValue: (value: string) => void }

/** A labelled control with what it's for said under it. `children` is given what ties it to both. */
function Labelled({
  id,
  label,
  hint,
  fieldClassName,
  children,
}: Labelled & { children: (tied: { id: string; 'aria-describedby'?: string }) => React.ReactNode }) {
  const own = useId()
  const field = id ?? own
  return (
    <div className={cn('flex flex-col gap-2', fieldClassName)}>
      <Label htmlFor={field}>{label}</Label>
      {children({ id: field, 'aria-describedby': hint ? `${field}_hint` : undefined })}
      {hint && (
        <p id={`${field}_hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  )
}

/** One line of text, or a date, a number, an address: whatever `type` says. */
export function TextField({
  id,
  label,
  hint,
  fieldClassName,
  onValue,
  ...input
}: Labelled & Typed & Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange' | 'id'>) {
  return (
    <Labelled id={id} label={label} hint={hint} fieldClassName={fieldClassName}>
      {(tied) => <Input {...tied} {...input} onChange={(event) => onValue(event.target.value)} />}
    </Labelled>
  )
}

/** Several lines of text. */
export function LinesField({
  id,
  label,
  hint,
  fieldClassName,
  onValue,
  ...input
}: Labelled & Typed & Omit<React.ComponentProps<'textarea'>, 'value' | 'onChange' | 'id'>) {
  return (
    <Labelled id={id} label={label} hint={hint} fieldClassName={fieldClassName}>
      {(tied) => (
        <textarea {...tied} {...input} className={FIELD_CLASS} onChange={(event) => onValue(event.target.value)} />
      )}
    </Labelled>
  )
}

/** One of a few choices. */
export function ChoiceField<Value extends string>({
  id,
  label,
  hint,
  fieldClassName,
  value,
  options,
  onValue,
}: Labelled & { value: Value; options: { value: Value; label: string }[]; onValue: (value: Value) => void }) {
  return (
    <Labelled id={id} label={label} hint={hint} fieldClassName={fieldClassName}>
      {(tied) => (
        <select
          {...tied}
          value={value}
          onChange={(event) => onValue(event.target.value as Value)}
          className="h-9 border border-input bg-transparent px-2 text-sm"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </Labelled>
  )
}

/** A row's own form: its fields, then saving it and, for one that exists, deleting it. */
export function RecordForm({
  record: { isBusy, save, remove },
  changes,
  saveLabel,
  deleteLabel,
  deleteTitle,
  deleteHint,
  children,
}: {
  record: { isBusy: boolean; save: (changes: never) => Promise<unknown>; remove?: () => Promise<unknown> }
  /** What the form holds now, as it's sent. */
  changes: object
  saveLabel: string
  deleteLabel: string
  /** Asked before deleting it. */
  deleteTitle: string
  deleteHint: string
  children: React.ReactNode
}) {
  return (
    <form
      method="post"
      onSubmit={(event) => {
        event.preventDefault()
        void save(changes as never)
      }}
      className="flex flex-col gap-4"
    >
      {children}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={isBusy}>
          {saveLabel}
        </Button>
        {remove && (
          <ConfirmButton
            label={deleteLabel}
            title={deleteTitle}
            hint={deleteHint}
            variant="destructive"
            size="default"
            destructive
            disabled={isBusy}
            onConfirm={remove}
          />
        )}
      </div>
    </form>
  )
}
