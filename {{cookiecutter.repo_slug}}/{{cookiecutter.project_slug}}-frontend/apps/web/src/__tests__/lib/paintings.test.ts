import { SEASON_CHOICES, readPaintings, writtenPaintings } from '@/lib/paintings'

import { describe, expect, it } from 'vitest'

describe('the paintings chosen', () => {
  it('are the project own until somebody chooses', () => {
    const own = { on: true, season: 'random', brush: false, wash: false }
    expect(readPaintings(undefined)).toEqual(own)
    expect(readPaintings('')).toEqual(own)
    expect(readPaintings('sideways.winter')).toEqual(own)
  })

  it('offer any season first, then each', () => {
    expect(SEASON_CHOICES).toEqual(['random', 'autumn', 'spring', 'summer', 'dusk'])
  })

  it('are written as words, and read back as they were', () => {
    const all = { on: false, season: 'dusk', brush: true, wash: true } as const
    const few = { on: true, season: 'random', brush: false, wash: false } as const
    expect([writtenPaintings(all), writtenPaintings(few)]).toEqual(['off.dusk.brush.wash', 'on.random'])
    expect([readPaintings('off.dusk.brush.wash'), readPaintings('on.random')]).toEqual([all, few])
    expect(readPaintings('on.dusk.wash')).toEqual({ on: true, season: 'dusk', brush: false, wash: true })
  })
})
