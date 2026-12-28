import {
  CheckSetting,
  ChoiceSetting,
  NumberSetting,
  SettingField,
  SettingsGroup,
} from '@/components/app-admin/settingsFields'

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

const onValue = () => undefined

describe('the settings fields', () => {
  it('set a group off with a line, but for the first of a form', () => {
    const { container } = render(
      <>
        <SettingsGroup first legend="One" className="pt-3">
          a
        </SettingsGroup>
        <SettingsGroup legend="Two">b</SettingsGroup>
      </>
    )
    const [first, second] = container.querySelectorAll('fieldset')
    expect([first.className, second.className]).toEqual(['p-4 text-sm', 'p-4 text-sm border-t border-border'])
    expect(first.querySelector('div')!.className).toBe('clear-left flex flex-col gap-3 pt-3')
  })

  it.each([
    [
      'a field',
      (said: object) => (
        <SettingField label="Days" {...said}>
          {(id) => <input id={id} />}
        </SettingField>
      ),
    ],
    ['a tick', (said: object) => <CheckSetting label="Days" {...said} value onValue={onValue} />],
  ])('say what %s is for and why it is fixed, quietly, and nothing without either', (_, field) => {
    const { container, rerender } = render(field({}))
    const extras = () => [...container.querySelectorAll('[class*="text-muted"]')]
    expect(extras()).toEqual([])
    expect(container.textContent).toBe('Days')

    rerender(field({ hint: 'What for.', note: 'Fixed.' }))
    expect(extras().map((each) => [each.className, each.textContent])).toEqual([
      ['text-muted-foreground', 'What for.'],
      ['text-xs text-muted-foreground', 'Fixed.'],
    ])
  })

  it('hold a number to its range', () => {
    render(<NumberSetting label="Days" range={[1, 9]} value={3} onValue={onValue} />)
    const field = screen.getByRole('spinbutton', { name: 'Days' }) as HTMLInputElement
    expect([field.min, field.max, field.value]).toEqual(['1', '9', '3'])
  })

  it('draw a choice like the fields beside it', () => {
    const choices = { a: 'All' }
    render(<ChoiceSetting label="Who" choices={choices} className="w-fit" value="a" onValue={onValue} />)
    expect(screen.getByRole('combobox', { name: 'Who' }).className).toBe(
      'h-9 rounded-md border border-input bg-transparent px-3 text-sm disabled:opacity-50 w-fit'
    )
  })
})
