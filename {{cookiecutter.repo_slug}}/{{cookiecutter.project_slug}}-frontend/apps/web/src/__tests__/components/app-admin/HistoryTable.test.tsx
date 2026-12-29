import { HistoryTable } from '@/components/app-admin/HistoryTable'

import type { Translate } from '@/i18n/config'

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

const WORDS = { title: 'History', empty: 'Nothing yet.', insert: 'Created', update: 'Changed' }
const t = ((key: string) => key) as unknown as Translate

describe('HistoryTable', () => {
  it('names each action, the fields it changed and when, and shows an action it has no name for as it is', () => {
    render(
      <HistoryTable
        words={WORDS}
        t={t}
        events={[
          {
            event_id: 1,
            action: 'update',
            changes: { name: 'x', email: 'y' },
            event_created_at: '2027-01-02T10:00:00Z',
          },
          // A retired action, with nothing recorded as changed.
          { event_id: 2, action: 'retired', changes: null, event_created_at: '2027-01-01T10:00:00Z' },
        ]}
      />
    )

    const rows = screen
      .getAllByRole('row')
      .map((row) => [...row.querySelectorAll('td')].map((cell) => cell.textContent))
    expect(rows[0].slice(0, 2)).toEqual(['Changed', 'name, email'])
    expect(rows[1].slice(0, 2)).toEqual(['retired', ''])
    expect(rows[0][2]).toMatch(/^Jan 2, 2027, 10:00\sAM$/)
  })

  it('says so when there is nothing', () => {
    render(<HistoryTable words={WORDS} t={t} />)

    expect(screen.getByText('Nothing yet.')).toBeTruthy()
  })
})
