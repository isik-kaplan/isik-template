import { LastExport } from '@/components/app-admin/LastExport'
import { buttonVariants } from '@/components/base/button'

import { i18next } from '@/i18n/client'
import type { Translate } from '@/i18n/config'

import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

const t = i18next.t.bind(i18next) as Translate
const shown = (more: object) => {
  const run = { id: 'r1', state: 'running', may: [], finished_at: null, progress_done: 3, progress_total: 9, ...more }
  return render(
    <LastExport run={run as unknown as Parameters<typeof LastExport>[0]['run']} file="http://files.test/r1" t={t} />
  )
}
const ENDED = '2026-12-27T01:00:00Z'

describe('LastExport', () => {
  it('shows how far one is, with a way to stop it', () => {
    shown({ may: ['cancel'] })
    expect(screen.getByRole('status').textContent).toContain('Export of people: Running')
    expect(screen.getByRole('progressbar', { name: 'Export people' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy()
    expect(screen.queryByText('Download the file')).toBeNull()
    expect(screen.getByRole('link', { name: 'Exports of people' }).getAttribute('href')).toBe('/people/exports')
  })

  it('offers the file once it is ready', () => {
    shown({ finished_at: ENDED, may: ['download'] })
    expect(screen.getByRole('status').textContent).toContain('Your export of people is ready.')
    expect(screen.getByRole('link', { name: 'Download the file' }).className).toBe(buttonVariants({ size: 'sm' }))
    const file = screen.getByRole<HTMLAnchorElement>('link', { name: 'Download the file' })
    expect(file.href).toBe('http://files.test/r1')
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull()
  })

  it('is gone once there is nothing to download', () => {
    const { container } = shown({ finished_at: ENDED, may: ['run_again'] })
    expect(container.innerHTML).toBe('')
  })
})
