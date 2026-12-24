import { BirthDateField } from '@/components/app-auth/BirthDateField'

import { LanguageProvider } from '@/lib/LanguageContext'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

const boxes = () => screen.getAllByRole('textbox') as HTMLInputElement[]

describe('BirthDateField', () => {
  it('is three empty number fields under one name, each with its own', () => {
    render(<BirthDateField onChange={vi.fn()} />)

    const group = screen.getByRole('group', { name: 'Date of birth' })
    const hint = document.getElementById(group.getAttribute('aria-describedby') as string)
    expect(hint?.textContent).toBe("In numbers. We check your age with it and don't keep it.")
    expect(boxes().map(({ value }) => value)).toEqual(['', '', ''])
    expect(boxes().map(({ inputMode }) => inputMode)).toEqual(['numeric', 'numeric', 'numeric'])
    expect(
      ['Day', 'Month', 'Year'].map((name) => (screen.getByLabelText(name) as HTMLInputElement).autocomplete)
    ).toEqual(['bday-day', 'bday-month', 'bday-year'])
    expect(['Day', 'Month', 'Year'].map((name) => (screen.getByLabelText(name) as HTMLInputElement).maxLength)).toEqual(
      [2, 2, 4]
    )
    expect(boxes().map((box) => box.getAttribute('aria-invalid'))).toEqual(['false', 'false', 'false'])
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it("stands in the reader's own order", () => {
    render(
      <LanguageProvider language="en" offered={['en']}>
        <BirthDateField onChange={vi.fn()} />
      </LanguageProvider>
    )

    expect(boxes()).toEqual(['Month', 'Day', 'Year'].map((name) => screen.getByLabelText(name)))
  })

  it('answers with a date once all three are there, and none while one is missing', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<BirthDateField onChange={onChange} />)

    await user.type(screen.getByLabelText('Day'), '3 ')
    await user.type(screen.getByLabelText('Month'), '7')
    expect(onChange).toHaveBeenLastCalledWith('')
    await user.type(screen.getByLabelText('Year'), '2001')
    expect(onChange).toHaveBeenLastCalledWith('2001-07-03')
    expect((screen.getByLabelText('Day') as HTMLInputElement).value).toBe('3')
    await user.clear(screen.getByLabelText('Day'))
    expect(onChange).toHaveBeenLastCalledWith('')
  })

  it('says what is wrong, on the group and each field', () => {
    render(<BirthDateField error="Enter your date of birth." onChange={vi.fn()} />)

    const described = screen.getByRole('group').getAttribute('aria-describedby')?.split(' ') as string[]
    expect(described).toHaveLength(2)
    expect(document.getElementById(described[1])).toBe(screen.getByRole('alert'))
    expect(screen.getByRole('alert').textContent).toBe('Enter your date of birth.')
    expect(boxes().map((box) => box.getAttribute('aria-invalid'))).toEqual(['true', 'true', 'true'])
  })
})
