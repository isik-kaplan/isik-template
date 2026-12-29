import { useWhen } from '@/lib/useDays'

import { act } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'

const At = () => useWhen().moment('2001-01-02T23:30:00Z')

afterEach(() => vi.restoreAllMocks())

it("reads in UTC from the server and in the browser's own zone after, with nothing for React to recover from", async () => {
  const formats = vi.spyOn(Intl, 'DateTimeFormat')
  const container = document.createElement('div')
  container.innerHTML = renderToString(<At />)
  // Named, as the server's own zone may be another.
  expect(formats.mock.calls.map(([, options]) => options?.timeZone)).toEqual(['UTC', 'UTC', 'UTC'])
  formats.mockRestore()
  expect(container.textContent).toMatch(/^Jan 2, 2001, 11:30\sPM$/)

  const zone = new Intl.DateTimeFormat().resolvedOptions()
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ ...zone, timeZone: 'Asia/Tokyo' })
  const onRecoverableError = vi.fn()
  await act(async () => hydrateRoot(container, <At />, { onRecoverableError }))

  expect(container.textContent).toMatch(/^Jan 3, 2001, 8:30\sAM$/)
  expect(onRecoverableError).not.toHaveBeenCalled()
})
