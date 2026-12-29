import { TimeZoneProvider, useTimeZone } from '@/lib/TimeZoneContext'
import { chooseToKeep } from '@/lib/storageChoices'

import { render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const Zone = () => useTimeZone()
const page = (
  <TimeZoneProvider last="Asia/Tokyo">
    <Zone />
  </TimeZoneProvider>
)

beforeEach(() => {
  const own = new Intl.DateTimeFormat().resolvedOptions()
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ ...own, timeZone: 'Europe/Berlin' })
})

afterEach(() => {
  vi.restoreAllMocks()
  document.cookie = 'time_zone=; path=/; max-age=0'
  chooseToKeep('time_zone', true)
})

describe('the time zone', () => {
  it('is the one the browser gave last while the server draws, and UTC where none was given', () => {
    expect(renderToString(page)).toBe('Asia/Tokyo')
    expect(renderToString(<Zone />)).toBe('UTC')
  })

  it("is the browser's own in the browser, which tells the server for a year", () => {
    const written = vi.spyOn(document, 'cookie', 'set')

    expect(render(page).container.textContent).toBe('Europe/Berlin')
    expect(written.mock.calls).toEqual([['time_zone=Europe%2FBerlin; path=/; max-age=31536000']])
  })

  it('is told to nobody who unticked it', () => {
    chooseToKeep('time_zone', false)
    render(page)

    expect(document.cookie).not.toContain('time_zone')
  })
})
