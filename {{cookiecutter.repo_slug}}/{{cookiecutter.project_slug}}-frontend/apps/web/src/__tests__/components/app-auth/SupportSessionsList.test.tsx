import { SupportSessionsList } from '@/components/app-auth/SupportSessionsList'

import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

describe('SupportSessionsList', () => {
  it('lists who from support signed in and when, marking the one still going', () => {
    render(
      <SupportSessionsList
        sessions={[
          { id: 's1', impersonator_label: 'Alice', session: 7, created_at: '2026-12-01T10:00:00Z', ended_at: null },
          {
            id: 's0',
            impersonator_label: 'Carol',
            session: null,
            created_at: '2026-11-01T10:00:00Z',
            ended_at: '2026-11-01T11:00:00Z',
          },
        ]}
      />
    )

    const panel = screen.getByRole('region', { name: 'Support sessions' })
    const [ongoing, ended] = within(panel).getAllByRole('listitem')
    expect(ongoing.textContent).toContain('Alice')
    expect(within(ongoing).getByText('Since Dec 1, 2026, 10:00 AM')).toBeTruthy()
    expect(within(ongoing).getByText('Going on now')).toBeTruthy()
    expect(ended.textContent).toContain('Carol')
    expect(within(ended).getByText('Nov 1, 2026, 10:00 AM to Nov 1, 2026, 11:00 AM')).toBeTruthy()
    expect(within(ended).queryByText('Going on now')).toBeNull()
    expect(within(panel).getByText(/^Each time somebody from support signed in as you\./)).toBeTruthy()
  })
})
