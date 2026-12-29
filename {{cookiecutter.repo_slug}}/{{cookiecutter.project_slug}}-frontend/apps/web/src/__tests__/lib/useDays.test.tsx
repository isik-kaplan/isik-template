import { useWhen } from '@/lib/useDays'

import { act, renderHook } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'

const AT = '2001-01-02T23:30:15Z'
const At = () => useWhen().moment(AT)

afterEach(() => vi.restoreAllMocks())

it("reads in UTC from the server and in the browser's own zone after, with nothing for React to recover from", async () => {
  const formats = vi.spyOn(Intl, 'DateTimeFormat')
  const container = document.createElement('div')
  container.innerHTML = renderToString(<At />)
  // Named, as the server's own zone may be another; and none made that nothing is written with.
  expect(formats.mock.calls.map(([, options]) => options?.timeZone)).toEqual(['UTC'])
  formats.mockRestore()
  expect(container.textContent).toMatch(/^Jan 2, 2001, 11:30\sPM$/)

  const zone = new Intl.DateTimeFormat().resolvedOptions()
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ ...zone, timeZone: 'Asia/Tokyo' })
  const onRecoverableError = vi.fn()
  await act(async () => hydrateRoot(container, <At />, { onRecoverableError }))

  expect(container.textContent).toMatch(/^Jan 3, 2001, 8:30\sAM$/)
  expect(onRecoverableError).not.toHaveBeenCalled()
})

it('says when as fully as it is asked to', () => {
  const { result } = renderHook(() => useWhen())
  const { day, date, time, exact } = result.current
  expect([day(AT), date(AT), time(AT), exact(AT)].map((said) => said.replace(/\s/g, ' '))).toEqual([
    'January 2, 2001',
    'Jan 2, 2001',
    '11:30 PM',
    'Jan 2, 2001, 11:30:15 PM',
  ])
})
