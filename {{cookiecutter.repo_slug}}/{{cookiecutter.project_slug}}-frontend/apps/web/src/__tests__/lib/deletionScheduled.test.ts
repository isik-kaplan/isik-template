import { DELETION_SCHEDULED_PATH, deletionMoment } from '@/lib/deletionScheduled'

import { describe, expect, it } from 'vitest'

describe('the page a scheduled deletion lands on', () => {
  it('is the signed-out one', () => {
    expect(DELETION_SCHEDULED_PATH).toBe('/auth/deletion-scheduled')
  })

  it('takes the moment as the address has it', () => {
    expect(deletionMoment('2030-06-15T12:00:00Z')).toBe('2030-06-15T12:00:00Z')
  })

  it.each([undefined, '', 'soon'])('knows no moment for %s', (on) => {
    expect(deletionMoment(on)).toBeNull()
  })
})
