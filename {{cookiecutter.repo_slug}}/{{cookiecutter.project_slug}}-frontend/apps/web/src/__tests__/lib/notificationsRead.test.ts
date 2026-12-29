import { onRead, tellRead } from '@/lib/notificationsRead'

import { expect, it, vi } from 'vitest'

it('tells everybody listening which one was read and when, until they stop', () => {
  const heard = vi.fn()
  const event = vi.fn()
  window.addEventListener('notifications-read', event, { once: true })
  const stop = onRead(heard)

  tellRead('n1', 'now')
  expect(heard).toHaveBeenLastCalledWith('n1', 'now')
  tellRead(null, 'later')
  expect(heard).toHaveBeenLastCalledWith(null, 'later')
  stop()
  tellRead('n2', 'last')

  expect(heard).toHaveBeenCalledTimes(2)
  expect(event).toHaveBeenCalledOnce()
})
