import { BirthDateField } from '@/components/BirthDateField'

import { look } from '@/theme'

import { fireEvent, render, screen } from '@testing-library/react-native'

const inputs = () => screen.getAllByTestId(/^birth-.*-input$/)

describe('BirthDateField', () => {
  it("is three empty number fields in the reader's order, each named", async () => {
    await render(<BirthDateField onChange={jest.fn()} />)

    expect(screen.getByText('Date of birth')).toBeTruthy()
    expect(screen.getByText("In numbers. We check your age with it and don't keep it.")).toBeTruthy()
    expect(
      inputs().map(({ props }) => [props.accessibilityLabel, props.keyboardType, props.maxLength, props.value])
    ).toEqual([
      ['Date of birth: Month', 'number-pad', 2, ''],
      ['Date of birth: Day', 'number-pad', 2, ''],
      ['Date of birth: Year', 'number-pad', 4, ''],
    ])
    expect(['Month', 'Day', 'Year'].map((label) => screen.getByText(label))).toHaveLength(3)
    expect(look.dateParts()).toEqual({ flexDirection: 'row', gap: 8 })
    expect(look.datePart()).toEqual({ flex: 1 })
  })

  it('answers with a date once all three are there, and none while one is missing', async () => {
    const onChange = jest.fn()
    await render(<BirthDateField onChange={onChange} />)

    await fireEvent.changeText(screen.getByTestId('birth-day-input'), '3 ')
    await fireEvent.changeText(screen.getByTestId('birth-month-input'), '7')
    expect(onChange).toHaveBeenLastCalledWith('')
    await fireEvent.changeText(screen.getByTestId('birth-year-input'), '2001')
    expect(onChange).toHaveBeenLastCalledWith('2001-07-03')
    expect(screen.getByTestId('birth-day-input').props.value).toBe('3')
  })
})
