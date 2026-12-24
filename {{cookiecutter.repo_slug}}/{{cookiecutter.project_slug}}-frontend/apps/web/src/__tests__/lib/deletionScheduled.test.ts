import { DELETION_SCHEDULED_PATH, deletionDay } from '@/lib/deletionScheduled'

import { describe, expect, it } from 'vitest'

describe('the page a scheduled deletion lands on', () => {
  it('is the signed-out one', () => {
    expect(DELETION_SCHEDULED_PATH).toBe('/auth/deletion-scheduled')
  })

  it("spells the day out in the reader's language", () => {
    expect(deletionDay('2030-06-15T12:00:00Z', 'en')).toBe('June 15, 2030')
    expect(deletionDay('2030-06-15T12:00:00Z', 'de')).toBe('15. Juni 2030')
  })

  it.each([undefined, '', 'soon'])('knows no day for %s', (on) => {
    expect(deletionDay(on, 'en')).toBeNull()
  })
})
