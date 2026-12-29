import { lastTimeZone } from '@/lib/lastTimeZone'

import { expect, it, vi } from 'vitest'

const cookie = vi.fn()
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (name: string) => cookie(name) }) }))

it.each([
  [undefined, 'UTC'],
  [{ value: '' }, 'UTC'],
  [{ value: 'Europe/Berlin' }, 'Europe/Berlin'],
  [{ value: 'Nowhere/<script>' }, 'UTC'],
])('takes the time zone cookie %j as %s', async (stored, zone) => {
  cookie.mockReturnValue(stored)

  expect(await lastTimeZone()).toBe(zone)
  expect(cookie).toHaveBeenCalledWith('time_zone')
})
