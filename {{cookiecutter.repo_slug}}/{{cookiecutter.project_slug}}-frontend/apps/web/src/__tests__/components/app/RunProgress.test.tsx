import { RunProgress } from '@/components/app/RunProgress'

import { i18next } from '@/i18n/client'
import type { Translate } from '@/i18n/config'

import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/components/app/KeepFresh', () => ({ KeepFresh: () => <i data-testid="fresh" /> }))

const t = i18next.t.bind(i18next) as Translate
const shown = (more: object) => {
  const run = { progress_done: 3, progress_total: 12, progress_note: '', finished_at: null, ...more }
  return render(<RunProgress run={run} label="Export people" t={t} />)
}

describe('RunProgress', () => {
  it('shows how far a run is, and keeps the page fresh meanwhile', () => {
    const { container } = shown({ progress_note: 'Writing' })
    const bar = screen.getByRole('progressbar', { name: 'Export people' }) as HTMLProgressElement
    expect([bar.value, bar.max]).toEqual([3, 12])
    expect(container.textContent).toBe('3 of 12 · Writing')
    expect(screen.getByTestId('fresh')).toBeTruthy()
  })

  it('leaves the page alone once it ended', () => {
    const { container } = shown({ finished_at: '2026-12-27T01:00:00Z' })
    expect(container.textContent).toBe('3 of 12')
    expect(screen.queryByTestId('fresh')).toBeNull()
  })

  it.each([{ progress_done: null }, { progress_total: null }])('has no bar for a run that does not say: %j', (more) => {
    shown(more)
    expect(screen.queryByRole('progressbar')).toBeNull()
  })
})
