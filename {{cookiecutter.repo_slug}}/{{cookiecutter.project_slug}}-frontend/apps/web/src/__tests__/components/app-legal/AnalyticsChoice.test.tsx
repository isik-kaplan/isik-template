import { AnalyticsChoice } from '@/components/app-legal/AnalyticsChoice'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'

const doNotTrack = (value: string | null) =>
  Object.defineProperty(navigator, 'doNotTrack', { value, configurable: true })

afterEach(() => {
  doNotTrack(null)
  window.localStorage.clear()
})

describe('AnalyticsChoice', () => {
  it('reads the choice and changes it, either way as easily', async () => {
    render(<AnalyticsChoice />)
    expect(screen.getByRole('status').textContent).toBe("You haven't chosen yet, so Google Analytics is off.")
    const [reject, accept] = screen.getAllByRole('button')
    expect(reject.className).toBe(accept.className)
    expect([reject, accept].map((button) => button.getAttribute('aria-pressed'))).toEqual(['false', 'false'])

    await userEvent.click(accept)
    expect(screen.getByRole('status').textContent).toBe('You accepted Google Analytics cookies.')
    expect([reject, accept].map((button) => button.getAttribute('aria-pressed'))).toEqual(['false', 'true'])

    await userEvent.click(reject)
    expect(screen.getByRole('status').textContent).toBe('You rejected Google Analytics cookies.')
    expect([reject, accept].map((button) => button.getAttribute('aria-pressed'))).toEqual(['true', 'false'])
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Reject', 'Accept'])
  })

  it("offers no choice over the browser's own", () => {
    doNotTrack('1')
    render(<AnalyticsChoice />)

    expect(screen.getByRole('status').textContent).toBe(
      'Your browser asks sites not to track you, so Google Analytics stays off.'
    )
    expect(screen.queryAllByRole('button')).toEqual([])
  })

  it('says nothing on the server, which cannot know', () => {
    expect(renderToString(<AnalyticsChoice />)).toBe('')
  })
})
