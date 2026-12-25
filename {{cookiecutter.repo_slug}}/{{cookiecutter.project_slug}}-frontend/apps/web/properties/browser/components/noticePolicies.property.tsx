import { NoticePolicyForm } from '@/components/app-admin/NoticePolicyForm'

import { freshDom } from '../../support/dom'
import { calls, navigation, toast } from '../../support/requests'
import { test } from '@fast-check/vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

const POLICIES = ['mandatory', 'default_on', 'default_off', 'never'] as const
const setting = fc.uniqueArray(fc.constantFrom(...POLICIES), { minLength: 1, maxLength: 4 }).chain((allowed) =>
  fc.record({
    allowed: fc.constant(allowed),
    policy: fc.constantFrom(...allowed),
    declared: fc.constantFrom(...allowed),
    picked: fc.constantFrom(...allowed),
  })
)

describe('who gets a notification', () => {
  test.prop([setting, fc.constantFrom(200, 400, 500)], {
    // Each button, and a refusal, every run.
    examples: [
      [{ allowed: [...POLICIES], policy: 'default_on', declared: 'default_on', picked: 'never' }, 200],
      [{ allowed: [...POLICIES], policy: 'never', declared: 'default_on', picked: 'never' }, 200],
      [{ allowed: [...POLICIES], policy: 'never', declared: 'default_on', picked: 'mandatory' }, 400],
    ],
    numRuns: 28,
  })('is saved as picked, or put back, and offered only where it would change something', async (given, status) => {
    freshDom()
    const { picked, ...shown } = given
    const sent = vi.fn(async () => new Response('{}', { status, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', sent)
    const kind = { id: 'k1', changeable: [{ channel: 'inbox', ...shown }] } as never
    render(<NoticePolicyForm kind={kind} />)

    fireEvent.change(screen.getByRole('combobox', { name: 'inbox' }), { target: { value: picked } })
    const save = screen.getByRole<HTMLButtonElement>('button', { name: 'Save' })
    const back = screen.queryByRole('button', { name: 'Back to the default' })
    expect(save.disabled).toBe(picked === shown.policy)
    expect(back !== null).toBe(shown.policy !== shown.declared)
    const [button, policy] = save.disabled ? [back, null] : [save, picked]
    if (!button) return
    fireEvent.click(button)
    await vi.waitFor(() => expect(status === 200 ? toast.success : toast.error).toHaveBeenCalled())

    const request = calls(sent)[0][0] as Request
    expect([request.method, new URL(request.url).pathname]).toEqual(['POST', '/v0/notifications/policies/k1/channel/'])
    expect(await request.json()).toEqual({ channel: 'inbox', policy })
    expect(navigation.refresh).toHaveBeenCalledTimes(status === 200 ? 1 : 0)
  })
})
