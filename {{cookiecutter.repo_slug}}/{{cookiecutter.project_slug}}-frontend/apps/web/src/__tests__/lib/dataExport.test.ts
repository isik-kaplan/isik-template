import type { Translate } from '@/i18n/config'
import { isBeingPrepared, standingOf } from '@/lib/dataExport'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { describe, expect, it } from 'vitest'

// The key, and what fills it in.
const t = ((key: string, filled?: object) =>
  filled ? `${key} ${Object.values(filled).join()}` : key) as unknown as Translate

type Export = ApiType<'DataExport'>
const when = new Intl.DateTimeFormat('en', { dateStyle: 'medium' })
const copy = (status: Export['status']): Export => ({
  id: 'e1',
  status,
  by_staff: true,
  created_at: '2026-12-01T10:00:00Z',
  ready_at: status === 'ready' ? '2026-12-01T10:05:00Z' : null,
  expires_at: status === 'ready' ? '2026-12-08T10:05:00Z' : null,
})

describe('isBeingPrepared', () => {
  it.each([
    ['queued', true],
    ['building', true],
    ['ready', false],
    ['failed', false],
    ['expired', false],
  ] as const)('takes %s as %s', (status, preparing) => {
    expect(isBeingPrepared(copy(status))).toBe(preparing)
  })
})

describe('standingOf', () => {
  it.each([
    [null, 'auth:personExportNone'],
    [copy('queued'), 'auth:personExportPreparing'],
    [copy('building'), 'auth:personExportPreparing'],
    [copy('ready'), 'auth:personExportReady Dec 8, 2026'],
    [copy('failed'), 'auth:personExportFailed Dec 1, 2026'],
    [copy('expired'), 'auth:personExportExpired Dec 1, 2026'],
  ])('says of %o: %s', (latest, said) => {
    expect(standingOf(latest, t, when)).toBe(said)
  })
})
