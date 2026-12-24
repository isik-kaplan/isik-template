import { ErrorText } from '@/components'

import { inTheDark } from '@/jest/inTheDark'
import { look, themeOf } from '@/theme'

import { render, screen } from '@testing-library/react-native'
import { AccessibilityInfo, Platform } from 'react-native'

describe('ErrorText', () => {
  it('renders its text', async () => {
    await render(<ErrorText testID="test-error">Something went wrong.</ErrorText>)
    expect(screen.getByTestId('test-error').props.children).toBe('Something went wrong.')
  })

  it('takes the shared error look from the theme', async () => {
    await render(<ErrorText testID="test-error">Something went wrong.</ErrorText>, inTheDark)
    expect(screen.getByTestId('test-error').props.style).toEqual(look.error(themeOf('dark')))
  })

  describe('is read out as it appears', () => {
    const os = Platform.OS
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => {})
    beforeEach(() => announce.mockClear())
    afterEach(() => {
      Platform.OS = os
    })

    it('by a live region on Android, which needs no telling', async () => {
      Platform.OS = 'android'
      await render(<ErrorText testID="test-error">Wrong code.</ErrorText>)
      const { accessibilityRole, accessibilityLiveRegion } = screen.getByTestId('test-error').props
      expect([accessibilityRole, accessibilityLiveRegion]).toEqual(['alert', 'assertive'])
      expect(announce).not.toHaveBeenCalled()
    })

    it('by an announcement on iOS, once for each message', async () => {
      Platform.OS = 'ios'
      const { rerender } = await render(<ErrorText>Wrong code.</ErrorText>)
      await rerender(<ErrorText testID="same">Wrong code.</ErrorText>)
      expect(announce.mock.calls).toEqual([['Wrong code.', { queue: true }]])
      await rerender(<ErrorText>Too many tries.</ErrorText>)
      expect(announce.mock.calls.slice(1)).toEqual([['Too many tries.', { queue: true }]])
    })

    it('but not when there is no text to say', async () => {
      Platform.OS = 'ios'
      await render(<ErrorText />)
      expect(announce).not.toHaveBeenCalled()
    })
  })
})
