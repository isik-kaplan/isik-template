import { paintingsHere } from '@/lib/paintingsHere'

import { expect, it, vi } from 'vitest'

const kept: Record<string, string> = {}
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (name: string) => (name in kept ? { value: kept[name] } : undefined) }),
}))

it('reads what this browser was told to paint, if anything', async () => {
  expect(await paintingsHere()).toMatchObject({ on: true, season: 'random' })
  kept.paintings = 'off.dusk'
  expect(await paintingsHere()).toMatchObject({ on: false, season: 'dusk' })
})
