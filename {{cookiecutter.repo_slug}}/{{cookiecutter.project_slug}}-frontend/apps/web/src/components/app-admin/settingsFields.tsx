'use client'

import type React from 'react'
import { useId } from 'react'

import { Input } from '@/components/base/input'

import { cn } from '@/lib/utils'

/** What every setting takes: what it's called and for, whether it may be changed, and what is said of it if not. */
type Setting<Value> = {
  label: string
  hint?: string
  note?: string
  disabled?: boolean
  value: Value
  onValue: (value: Value) => void
}

/** Settings that belong together, under what they're about. */
export function SettingsGroup({
  legend,
  first,
  className,
  children,
}: {
  legend: string
  /** The form's first, with no line above it. */
  first?: boolean
  className?: string
  children: React.ReactNode
}) {
  return (
    <fieldset className={cn('p-4 text-sm', !first && 'border-t border-border')}>
      <legend className="float-left mb-3 w-full font-medium">{legend}</legend>
      <div className={cn('clear-left flex flex-col gap-3', className)}>{children}</div>
    </fieldset>
  )
}

/** Any control with its name above and what it's for under it; `children` is given the id its name points at. */
export function SettingField({
  label,
  hint,
  note,
  children,
}: Pick<Setting<never>, 'label' | 'hint' | 'note'> & { children: (id: string) => React.ReactNode }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id}>{label}</label>
      {children(id)}
      {hint && <span className="text-muted-foreground">{hint}</span>}
      {note && <span className="text-xs text-muted-foreground">{note}</span>}
    </div>
  )
}

export function CheckSetting({ label, hint, note, disabled, value, onValue }: Setting<boolean>) {
  return (
    <label className="flex items-start gap-2">
      <input
        type="checkbox"
        className="mt-px"
        checked={value}
        disabled={disabled}
        onChange={(event) => onValue(event.target.checked)}
      />
      <span className="flex flex-col">
        <span>{label}</span>
        {hint && <span className="text-muted-foreground">{hint}</span>}
        {note && <span className="text-xs text-muted-foreground">{note}</span>}
      </span>
    </label>
  )
}

export function NumberSetting({
  range: [min, max],
  disabled,
  value,
  onValue,
  ...said
}: Setting<number> & { range: [number, number] }) {
  return (
    <SettingField {...said}>
      {(id) => (
        <Input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          className="w-24"
          value={value}
          disabled={disabled}
          onChange={(event) => onValue(Number(event.target.value))}
        />
      )}
    </SettingField>
  )
}

/** One of a few, in the order `choices` lists them. */
export function ChoiceSetting<Value extends string>({
  choices,
  className,
  disabled,
  value,
  onValue,
  ...said
}: Setting<Value> & { choices: Record<Value, string>; className?: string }) {
  return (
    <SettingField {...said}>
      {(id) => (
        <select
          id={id}
          className={cn(
            'h-9 rounded-md border border-input bg-transparent px-3 text-sm disabled:opacity-50',
            className
          )}
          value={value}
          disabled={disabled}
          onChange={(event) => onValue(event.target.value as Value)}
        >
          {(Object.keys(choices) as Value[]).map((choice) => (
            <option key={choice} value={choice}>
              {choices[choice]}
            </option>
          ))}
        </select>
      )}
    </SettingField>
  )
}

export type ExplainedChoice<Value extends string> = { value: Value; label: string; hint: string; disabled?: boolean }

/** One of a few, each explained beside its button. */
export function ExplainedChoices<Value extends string>({
  name,
  value,
  choices,
  onValue,
}: {
  name: string
  value: Value
  choices: ExplainedChoice<Value>[]
  onValue: (value: Value) => void
}) {
  const id = useId()
  return choices.map((choice) => (
    <div key={choice.value} className="flex items-start gap-2 text-sm">
      <input
        type="radio"
        id={`${id}-${choice.value}`}
        className="mt-px"
        name={name}
        value={choice.value}
        checked={value === choice.value}
        disabled={choice.disabled}
        aria-describedby={`${id}-${choice.value}-hint`}
        onChange={() => onValue(choice.value)}
      />
      <span className="flex flex-col">
        <label htmlFor={`${id}-${choice.value}`}>{choice.label}</label>
        <span id={`${id}-${choice.value}-hint`} className="text-muted-foreground">
          {choice.hint}
        </span>
      </span>
    </div>
  ))
}
