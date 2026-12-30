import { GrantFeatureForm } from '@/components/app-admin/GrantFeatureForm'
import { PersonFeatures } from '@/components/app-admin/PersonFeatures'
import { PersonSettings } from '@/components/app-admin/PersonSettings'
{%- if cookiecutter.personal_access_tokens != "excluded" %}
import { RevokeTokenButton } from '@/components/app-admin/RevokeTokenButton'
import { TokensBulkActions } from '@/components/app-admin/TokensBulkActions'
import { BulkSelection, RowBox } from '@/components/app/BulkSelection'
{%- endif %}

import { {% if cookiecutter.personal_access_tokens != "excluded" %}confirming, {% endif %}freshDom } from '../../support/dom'
import { calls, navigation, toast } from '../../support/requests'
import { test } from '@fast-check/vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

const answering = (ok: boolean) => {
  const sent = vi.fn(async () =>
    ok ? new Response('[]', { status: 200 }) : new Response('{"detail": "No."}', { status: 400 })
  )
  vi.stubGlobal('fetch', sent)
  return sent
}

const DECLARED = [{ name: 'webhooks', label: 'Webhooks', description: '', holders: 1 }]
const grant = fc.record({
  id: fc.constantFrom('g1', 'g2'),
  feature: fc.constantFrom('webhooks', 'retired'),
  // A project's own source shows as its name.
  source: fc.constantFrom('staff', 'trial', {% if cookiecutter.billing != "excluded" %}'revenuecat', {% endif %}'invoice'),
  expires_at: fc.constantFrom(null, '2027-01-01T00:00:00Z'),
  status: fc.constantFrom('active' as const, 'revoked' as const),
})
type Grant = typeof grant extends fc.Arbitrary<infer G> ? G : never
const setting = fc.record({
  name: fc.constantFrom('a', 'b'),
  label: fc.constant('A setting'),
  description: fc.constant('About it.'),
  value: fc.oneof(fc.boolean(), fc.integer({ min: 0, max: 90 }), fc.constantFrom('text', null)),
  origin: fc.constantFrom('default', 'own', 'limited', 'feature_missing', 'forced'),
  source: fc.constant(null),
  reason: fc.constantFrom(null, 'Billing.'),
})

describe("a person's features", () => {
  test.prop([fc.boolean()])('offers nothing to pick while no feature is declared', async (mayGrant) => {
    freshDom()
    answering(true)
    render(<PersonFeatures holder="u2" grants={[]} declared={[]} mayGrant={mayGrant} />)
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
    expect(screen.queryByRole('button', { name: 'Grant' })).toBeNull()
  })

  test.prop(
    [fc.uniqueArray(grant, { selector: (each) => each.id, maxLength: 2 }), fc.boolean(), fc.boolean()],
    // An active grant revoked by someone who may, and it going through: pinned, so the success path always runs.
    {
      examples: [
        [[{ id: 'g1', feature: 'webhooks', source: 'staff', expires_at: null, status: 'active' }], true, true],
        // A grant with no end, which only a refused one draws.
        [[], true, false],
        // Every source by its name.
        ...(['trial', {% if cookiecutter.billing != "excluded" %}'revenuecat', {% endif %}'invoice'] as const).map((source): [Grant[], boolean, boolean] => [
          [{ id: 'g1', feature: 'webhooks', source, expires_at: null, status: 'active' }],
          false,
          true,
        ]),
      ],
    }
  )('list each grant, and grant or revoke where allowed, saying how that went', async (grants, mayGrant, ok) => {
    freshDom()
    const sent = answering(ok)
    render(<PersonFeatures holder="u2" grants={grants as never} declared={DECLARED as never} mayGrant={mayGrant} />)
    expect(screen.queryAllByRole('listitem')).toHaveLength(grants.length)
    const revoke = screen.queryAllByRole('button', { name: 'Revoke' })
    expect(revoke).toHaveLength(mayGrant ? grants.filter((each) => each.status === 'active').length : 0)
    if (revoke[0]) {
      fireEvent.click(revoke[0])
      await vi.waitFor(() => expect(sent).toHaveBeenCalled())
      expect((calls(sent)[0][0] as Request).method).toBe('DELETE')
      await vi.waitFor(() => expect(ok ? toast.success : toast.error).toHaveBeenCalled())
    }
    if (mayGrant) {
      sent.mockClear()
      fireEvent.click(screen.getByRole('button', { name: 'Grant' }))
      fireEvent.change(screen.getByLabelText('Feature'), { target: { value: 'webhooks' } })
      fireEvent.change(screen.getByLabelText('Until (empty for no end)'), {
        target: { value: ok ? '2027-02-03' : '' },
      })
      fireEvent.click(screen.getAllByRole('button', { name: 'Grant' }).at(-1)!)
      await vi.waitFor(() => expect(sent).toHaveBeenCalled())
      expect(new URL((calls(sent)[0][0] as Request).url).pathname).toBe('/v0/feature-grants/')
    }
  })
})

describe('granting from the features page', () => {
  test.prop([fc.integer({ min: 1, max: 3 }), fc.nat(), fc.boolean(), fc.boolean()])(
    'grants to whoever is picked from what the search finds, and to nobody once cleared',
    async (found, pick, ok, cleared) => {
      freshDom()
      const people = Array.from({ length: found }, (_, at) => ({
        id: `u${at}`,
        username: `person${at}`,
        email: `person${at}@x.test`,
        first_name: '',
        last_name: '',
      }))
      const sent = vi.fn(async (request: Request) =>
        request.method === 'GET'
          ? new Response(JSON.stringify({ results: people, total_pages: 1 }), { status: 200 })
          : new Response(ok ? '{}' : '{"detail": "No."}', { status: ok ? 201 : 400 })
      )
      vi.stubGlobal('fetch', sent)
      render(<GrantFeatureForm declared={DECLARED as never} />)

      fireEvent.click(screen.getByRole('button', { name: 'Grant' }))
      const chosen = people[pick % found]
      fireEvent.focus(screen.getByRole('combobox', { name: 'Person' }))
      fireEvent.click(await screen.findByRole('option', { name: chosen.username }))
      const grantButton = screen.getAllByRole('button', { name: 'Grant' }).at(-1) as HTMLButtonElement
      if (cleared) {
        fireEvent.focus(screen.getByRole('combobox', { name: 'Person' }))
        fireEvent.click(await screen.findByRole('option', { name: 'Pick a person' }))
        expect(grantButton.disabled).toBe(true)
        return
      }
      fireEvent.click(grantButton)

      await vi.waitFor(() => expect(calls(sent).some(([request]) => (request as Request).method === 'POST')).toBe(true))
      const grant = calls(sent).find(([request]) => (request as Request).method === 'POST')![0] as Request
      expect(JSON.parse(await grant.text())).toMatchObject({ holder: chosen.id, feature: 'webhooks' })
      await vi.waitFor(() => expect(ok ? toast.success : toast.error).toHaveBeenCalled())
    }
  )
})

describe("a person's settings", () => {
  test.prop([setting])('release a forced one and read the page again once it is released', async (drawn) => {
    freshDom()
    navigation.refresh.mockClear()
    answering(true)
    render(<PersonSettings holder="u2" settings={[{ ...drawn, origin: 'forced' }] as never} mayForce />)

    fireEvent.click(screen.getByRole('button', { name: 'Release' }))

    await vi.waitFor(() => expect(navigation.refresh).toHaveBeenCalled())
  })

  test.prop([fc.uniqueArray(setting, { selector: (each) => each.name, minLength: 1, maxLength: 2 }), fc.boolean()])(
    'show each with why it has its value, and force or release it, typed as it is',
    async (settings, ok) => {
      freshDom()
      const sent = answering(ok)
      render(<PersonSettings holder="u2" settings={settings as never} mayForce />)
      const first = settings[0]
      if (first.origin === 'forced') {
        fireEvent.click(screen.getAllByRole('button', { name: 'Release' })[0])
        await vi.waitFor(() => expect(sent).toHaveBeenCalled())
        expect(new URL((calls(sent)[0][0] as Request).url).pathname).toBe('/v0/feature-settings/release/')
      } else {
        fireEvent.click(screen.getAllByRole('button', { name: 'Force' })[0])
        const field = screen.getByLabelText('Value') as HTMLInputElement
        fireEvent.change(field, { target: { value: typeof first.value === 'boolean' ? 'true' : '7' } })
        fireEvent.change(screen.getByLabelText('Reason, shown to them (40 characters at least)'), {
          target: { value: 'Because.' },
        })
        fireEvent.click(
          within(screen.getByRole('region', { name: 'Force A setting' })).getByRole('button', { name: 'Force' })
        )
        await vi.waitFor(() => expect(sent).toHaveBeenCalled())
        const body = JSON.parse(await (calls(sent)[0][0] as Request).text())
        // What each typed field holds, sent typed as the setting is.
        const typed = { boolean: true, number: 7 } as Record<string, unknown>
        const expected = typed[typeof first.value] ?? '7'
        expect(body).toEqual({ holder: 'u2', name: first.name, value: expected, reason: 'Because.' })
      }
      await vi.waitFor(() => expect(ok ? toast.success : toast.error).toHaveBeenCalled())
    }
  )
})
{%- if cookiecutter.personal_access_tokens != "excluded" %}

describe("revoking somebody's token", () => {
  // Gone from its own page and from a list, each at least once.
  test.prop([fc.boolean(), fc.option(fc.constant('/tokens'), { nil: undefined })], {
    examples: [
      [true, '/tokens'],
      [true, undefined],
    ],
  })("sends the revoke, says how it went, and leaves the token's own page once it is gone", async (ok, gone) => {
    freshDom()
    const sent = answering(ok)
    render(<RevokeTokenButton id="t1" gone={gone} />)
    await confirming(screen.getByRole('button', { name: 'Revoke' }))
    await vi.waitFor(() => expect(sent).toHaveBeenCalled())
    expect(new URL((calls(sent)[0][0] as Request).url).pathname).toBe('/v0/staff-personal-access-tokens/t1/')
    await vi.waitFor(() => expect(ok ? toast.success : toast.error).toHaveBeenCalled())
    expect(navigation.push).toHaveBeenCalledTimes(ok && gone ? 1 : 0)
    expect(navigation.refresh).toHaveBeenCalledTimes(ok && !gone ? 1 : 0)
  })

  test.prop([fc.uniqueArray(fc.uuid(), { minLength: 1, maxLength: 3 }), fc.nat(), fc.boolean()])(
    'revokes every picked one at once under one key, reading the page again once done',
    async (ids, left, ok) => {
      freshDom()
      const sent = answering(ok)
      render(
        <BulkSelection ids={ids}>
          <TokensBulkActions />
          {ids.map((id) => (
            <RowBox key={id} id={id} label={`Pick ${id}`} />
          ))}
        </BulkSelection>
      )
      // One row left unpicked wherever there is more than one.
      const picked = ids.length > 1 ? ids.filter((_, index) => index !== left % ids.length) : ids
      for (const id of picked) fireEvent.click(screen.getByRole('checkbox', { name: `Pick ${id}` }))
      fireEvent.click(screen.getByRole('button', { name: 'Revoke' }))
      fireEvent.click(screen.getAllByRole('button', { name: 'Revoke' }).at(-1)!)
      await vi.waitFor(() => expect(sent).toHaveBeenCalled())

      const request = calls(sent)[0][0] as Request
      expect([request.method, new URL(request.url).pathname]).toEqual([
        'POST',
        '/v0/staff-personal-access-tokens/revoke/',
      ])
      expect(request.headers.get('Idempotency-Key')).toBeTruthy()
      expect(await request.json()).toEqual({ ids: picked })
      await vi.waitFor(() => expect(ok ? toast.success : toast.error).toHaveBeenCalled())
      expect(navigation.refresh).toHaveBeenCalledTimes(ok ? 1 : 0)
    }
  )
})
{%- endif %}
