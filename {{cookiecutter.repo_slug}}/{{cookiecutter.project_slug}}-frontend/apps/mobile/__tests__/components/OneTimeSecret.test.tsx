import { OneTimeSecret } from '@/components'

import { look, themeOf } from '@/theme'

import { hiddenSecret } from '@{{ cookiecutter.repo_slug }}/api'

import { fireEvent, render, screen, within } from '@testing-library/react-native'
import { setStringAsync } from 'expo-clipboard'

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }))

describe('OneTimeSecret', () => {
  it('frames what it shows, and copies it, saying so', async () => {
    await render(<OneTimeSecret testID="secret" value="s3cret" />)

    expect(screen.getByTestId('secret').props).toMatchObject({ children: hiddenSecret('s3cret'), selectable: false })
    expect(screen.getByTestId('secret').parent).toHaveStyle(look.framed(themeOf('light')))
    expect(within(screen.getByTestId('secret-copy')).getByText('Copy')).toBeTruthy()
    expect(screen.getByTestId('secret-actions').props.style).toEqual({
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 16,
    })
    expect(setStringAsync).not.toHaveBeenCalled()

    await fireEvent.press(screen.getByTestId('secret-copy'))
    expect(setStringAsync).toHaveBeenCalledWith('s3cret')
    expect(await within(screen.getByTestId('secret-copy')).findByText('Copied')).toBeTruthy()
  })

  it('shows it when asked to, and hides it again', async () => {
    await render(<OneTimeSecret testID="secret" value="s3cret" />)
    const press = () => fireEvent.press(screen.getByTestId('secret-show'))
    expect(within(screen.getByTestId('secret-show')).getByText('Show')).toBeTruthy()

    await press()
    expect(screen.getByTestId('secret').props).toMatchObject({ children: 's3cret', selectable: true })
    expect(within(screen.getByTestId('secret-show')).getByText('Hide')).toBeTruthy()

    await press()
    expect(screen.getByTestId('secret').props.children).toBe(hiddenSecret('s3cret'))
  })
})
