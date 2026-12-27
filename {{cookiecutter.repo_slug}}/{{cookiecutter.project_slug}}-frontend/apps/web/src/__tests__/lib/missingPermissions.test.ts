import { type Missing, missingInWords, sayingWhatIsMissing } from '@/lib/missingPermissions'

import { toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

const GRANT = { name: 'users:grant:rights', title: 'Change what other people may do' }
const SEE = { name: 'users:manage:user', title: 'See accounts' }
const PLAIN = { name: 'a:b:c', title: 'Do that' }

const answering = (status: number, body: BodyInit) => sayingWhatIsMissing(async () => new Response(body, { status }))
const lacking = (missing: Missing) => JSON.stringify({ detail: 'No.', missing })

describe('missingInWords', () => {
  it.each<[Missing, string]>([
    [{ all_of: [GRANT] }, 'Change what other people may do'],
    [{ all_of: [GRANT, SEE] }, 'Change what other people may do and See accounts'],
    [{ any_of: [GRANT, SEE] }, 'Change what other people may do or See accounts'],
    [{ any_of: [PLAIN, { all_of: [GRANT, SEE] }] }, 'Do that or (Change what other people may do and See accounts)'],
  ])('says %o', (missing, said) => {
    expect(missingInWords(missing)).toBe(said)
  })
})

describe('sayingWhatIsMissing', () => {
  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllGlobals()
  })

  it.each([
    ['an address', 'http://api.test/v0/groups/', { method: 'POST' }],
    ['a request', new Request('http://api.test/v0/groups/', { method: 'DELETE' }), undefined],
  ])(
    'says which permission a refused act wanted, asked with %s, and leaves the answer to be read',
    async (...asked) => {
      const [, input, init] = asked
      const response = await answering(403, lacking({ all_of: [GRANT] }))(input, init)

      expect(toast.error).toHaveBeenCalledExactlyOnceWith(
        "This takes a permission you don't have: Change what other people may do."
      )
      expect((await response.json()).detail).toBe('No.')
    }
  )

  it.each([
    ['no permission would lift it', 403, JSON.stringify({ detail: 'No.', code: 'switched_off' }), 'POST'],
    ['the refusal is no JSON', 403, 'nginx', 'POST'],
    ['the refusal is null', 403, 'null', 'POST'],
    ['it was no refusal', 400, lacking({ all_of: [GRANT] }), 'POST'],
    ['a page only read something', 403, lacking({ all_of: [GRANT] }), undefined],
  ])('says nothing when %s', async (_when, status, body, method) => {
    expect((await answering(status, body)('http://api.test/', { method })).status).toBe(status)

    expect(toast.error).not.toHaveBeenCalled()
  })

  it('says nothing on the server, where nobody would see it', async () => {
    vi.stubGlobal('window', undefined)

    await answering(403, lacking({ all_of: [GRANT] }))('http://api.test/', { method: 'POST' })

    expect(toast.error).not.toHaveBeenCalled()
  })
})
