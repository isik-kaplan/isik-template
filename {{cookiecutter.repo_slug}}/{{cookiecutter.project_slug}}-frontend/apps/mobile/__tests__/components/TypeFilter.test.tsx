import { TypeFilter } from '@/components'

import { fireEvent, render, screen, within } from '@testing-library/react-native'

const OPTIONS = [
  { value: 'a', label: 'Apples' },
  { value: 'b', label: 'Pears' },
]
const label = () => within(screen.getByTestId('types-open'))

it('names what is chosen, and offers each only once opened', async () => {
  const onChange = jest.fn()
  const view = await render(<TypeFilter testID="types" options={OPTIONS} value={[]} onChange={onChange} />)
  expect(label().getByText('Type: All types')).toBeTruthy()
  expect(screen.queryByTestId('types-a')).toBeNull()
  expect(screen.getByTestId('types').props.style).toEqual({ gap: 8 })

  await fireEvent.press(screen.getByTestId('types-open'))
  await fireEvent.press(screen.getByTestId('types-b'))
  expect(onChange).toHaveBeenLastCalledWith(['b'])

  await view.rerender(<TypeFilter testID="types" options={OPTIONS} value={['b']} onChange={onChange} />)
  expect(label().getByText('Type: Pears')).toBeTruthy()
  expect(screen.getByTestId('types-b').props.accessibilityState).toMatchObject({ selected: true })
  expect(screen.getByTestId('types-a').props.accessibilityState).toMatchObject({ selected: false })
  await fireEvent.press(screen.getByTestId('types-a'))
  expect(onChange).toHaveBeenLastCalledWith(['b', 'a'])

  await view.rerender(<TypeFilter testID="types" options={OPTIONS} value={['b', 'a']} onChange={onChange} />)
  expect(label().getByText('Type: Apples, Pears')).toBeTruthy()
  await fireEvent.press(screen.getByTestId('types-b'))
  expect(onChange).toHaveBeenLastCalledWith(['a'])

  await fireEvent.press(screen.getByTestId('types-open'))
  expect(screen.queryByTestId('types-a')).toBeNull()
})
