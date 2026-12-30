import { OneTimeSecret } from '@/components'

import { fireEvent, render, screen } from '@testing-library/react-native'
import { setStringAsync } from 'expo-clipboard'
import fc from 'fast-check'

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }))
const copied = jest.mocked(setStringAsync)

describe('something shown once', () => {
  it('is copied whole whether shown or not, and says so only once it was', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.stringMatching(/^[A-Za-z0-9]{16,40}$/),
        fc.boolean(),
        fc.boolean(),
        async (value, shows, works) => {
          copied.mockReset().mockResolvedValue(works)
          const view = await render(<OneTimeSecret testID="secret" value={value} />)
          const said = () => screen.getByTestId('secret').props.children
          expect(said()).not.toContain(value)
          if (shows) await fireEvent.press(screen.getByTestId('secret-show'))
          expect(said() === value).toBe(shows)
          await fireEvent.press(screen.getByTestId('secret-copy'))
          expect(copied.mock.calls).toEqual([[value]])
          expect(Boolean(screen.queryByText('Copied'))).toBe(works)
          await view.unmount()
        }
      ),
      {
        examples: [
          ['a'.repeat(20), true, true],
          ['a'.repeat(20), false, false],
        ],
      }
    )
  })
})
