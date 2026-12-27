import { type Missing, missingInWords, sayingWhatIsMissing } from '@/lib/missingPermissions'

import { toast } from '../../support/requests'
import { test } from '@fast-check/vitest'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

const permission = fc
  .tuple(fc.stringMatching(/^[a-z]{2,8}:[a-z]{2,8}:[a-z]{2,8}$/), fc.stringMatching(/^[A-Z][a-z]{2,10}$/))
  .map(([name, title]) => ({ name, title }))
const group = <T>(members: fc.Arbitrary<T>) =>
  fc
    .tuple(fc.boolean(), fc.array(members, { minLength: 1, maxLength: 3 }))
    .map(([all, of]) => (all ? { all_of: of } : { any_of: of }) as Missing)
const missing = group(fc.oneof(permission, group(permission)))

const titles = (each: Missing): string[] =>
  ('all_of' in each ? each.all_of : each.any_of).flatMap((one) => ('name' in one ? [one.title] : titles(one)))

describe('what a refused act wanted', () => {
  // Asked with an address, or with a request of its own.
  test.prop([missing, fc.constantFrom('POST', 'PATCH', 'DELETE', 'GET'), fc.constantFrom(403, 400), fc.boolean()], {
    examples: [
      [{ all_of: [{ name: 'a:b:c', title: 'Do' }] }, 'POST', 403, true],
      [{ all_of: [{ name: 'a:b:c', title: 'Do' }] }, 'POST', 403, false],
      [{ any_of: [{ name: 'a:b:c', title: 'Do' }] }, 'GET', 403, true],
    ],
  })('is named whole, once, and only for an act that was refused', async (wanted, method, status, address) => {
    toast.error.mockClear()
    const answer = vi.fn(async () => Response.json({ missing: wanted }, { status }))
    const response = await (address
      ? sayingWhatIsMissing(answer)('http://api.test/', method === 'GET' ? undefined : { method })
      : sayingWhatIsMissing(answer)(new Request('http://api.test/', { method })))

    expect((await response.json()).missing).toEqual(wanted)
    const told = method !== 'GET' && status === 403
    expect(toast.error).toHaveBeenCalledTimes(told ? 1 : 0)
    if (told) for (const title of titles(wanted)) expect(toast.error.mock.calls[0][0]).toContain(title)
    expect(missingInWords(wanted).split('(').length).toBe(missingInWords(wanted).split(')').length)
  })

  test.prop([fc.constantFrom('nginx', 'null', '{}')], { examples: [['nginx'], ['null'], ['{}']] })(
    'is not made up from an answer that names none',
    async (body) => {
      toast.error.mockClear()
      const response = await sayingWhatIsMissing(async () => new Response(body, { status: 403 }))('http://api.test/', {
        method: 'POST',
      })
      expect(await response.text()).toBe(body)
      expect(toast.error).not.toHaveBeenCalled()
    }
  )
})
