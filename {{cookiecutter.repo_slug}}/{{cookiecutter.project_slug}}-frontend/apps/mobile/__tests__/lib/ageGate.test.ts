import { leaveThisPhone, led, meetAge } from '@/lib/ageGate'

let mockAccount: object | undefined
const mockConfigAsked = jest.fn()
jest.mock('@/lib/authConfig', () => ({
  authConfig: async () => {
    mockConfigAsked()
    return { data: mockAccount && { data: { account: mockAccount } } }
  },
}))
const mockStoreSays = jest.fn()
jest.mock('@/lib/storeAge', () => ({ storeSays: (...args: unknown[]) => mockStoreSays(...args) }))
const mockDid: string[] = []
const mockForgetPush = jest.fn()
jest.mock('@/lib/push', () => ({ forgetPush: () => mockForgetPush() }))
{%- if cookiecutter.offline != "excluded" %}
const mockForgetCopy = jest.fn()
jest.mock('@/lib/offline', () => ({ forgetCopy: () => mockForgetCopy() }))
{%- endif %}
jest.mock('@/lib/session', () => ({ getAuthApi: () => ({ logout: async () => mockDid.push('signed out') }) }))
const mockTooYoung = jest.fn()
jest.mock('@/lib/api', () => ({
  getApi: () => ({
    tooYoungByStore: async (...args: unknown[]) => {
      mockTooYoung(...args)
      mockDid.push('told the server')
    },
  }),
}))
jest.mock('@/lib/age', () => ({
  ...jest.requireActual('@/lib/age'),
  noteTurnedAway: async () => mockDid.push('noted'),
}))
const mockReplace = jest.fn()
const mockPush = jest.fn()
jest.mock('expo-router', () => ({
  router: { replace: (...args: unknown[]) => mockReplace(...args), push: (...args: unknown[]) => mockPush(...args) },
}))

const ON = { minimum_age: 13, store_age_check: true, store_age_regions: ['US'] }
const WITHDRAWN = { pathname: '/too-young', params: { why: 'withdrawn' } }

beforeEach(() => {
  jest.clearAllMocks()
  mockDid.length = 0
  mockAccount = ON
  mockStoreSays.mockResolvedValue('old_enough')
  mockForgetPush.mockImplementation(async () => mockDid.push('forgot pushes'))
{%- if cookiecutter.offline != "excluded" %}
  mockForgetCopy.mockResolvedValue(undefined)
{%- endif %}
})

describe('meetAge', () => {
  it('asks nothing of anybody while neither is on', async () => {
    await meetAge({})

    expect(mockConfigAsked).not.toHaveBeenCalled()
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it.each([
    ['now', [['/age']]],
    ['2027-01-15', []],
  ])('with a birth date owed %s goes to %o', async (age_due, expected) => {
    await meetAge({ age_due })

    expect(mockReplace.mock.calls).toEqual(expected)
    expect(mockConfigAsked).not.toHaveBeenCalled()
  })

  it.each(['old_enough', 'unknown'])('leaves somebody the store calls %s where they are', async (answer) => {
    mockStoreSays.mockResolvedValue(answer)
    await meetAge({ store_age_check: true })

    expect(mockStoreSays.mock.calls).toEqual([[13, ['US']]])
    expect(mockDid).toEqual([])
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('has the account of somebody too young deleted, then forgets them here', async () => {
    mockStoreSays.mockResolvedValue('too_young')
    await meetAge({ store_age_check: true })

    expect(mockDid).toEqual(['told the server', 'noted', 'forgot pushes', 'signed out'])
    expect(mockTooYoung.mock.calls).toEqual([[]])
    expect(mockReplace.mock.calls).toEqual([['/too-young']])
  })

  it('signs this phone out when a parent took their permission back, and deletes nothing', async () => {
    mockStoreSays.mockResolvedValue('withdrawn')
    await meetAge({ store_age_check: true })

    expect(mockDid).toEqual(['forgot pushes', 'signed out'])
    expect(mockReplace.mock.calls).toEqual([[WITHDRAWN]])
  })

  it('holds somebody at confirming their age, still signed in', async () => {
    mockStoreSays.mockResolvedValue('confirm_first')
    await meetAge({ store_age_check: true })

    expect(mockDid).toEqual([])
    expect(mockReplace.mock.calls).toEqual([['/confirm-age']])
  })

  it.each([undefined, { ...ON, store_age_check: false }])(
    'asks no store once the server no longer wants it, or says nothing: %o',
    async (account) => {
      mockAccount = account
      await meetAge({ store_age_check: true })

      expect(mockStoreSays).not.toHaveBeenCalled()
    }
  )

  it("brings the store's prompt up once for two screens starting together, and again later", async () => {
    await Promise.all([meetAge({ store_age_check: true }), meetAge({ store_age_check: true })])
    expect(mockStoreSays).toHaveBeenCalledTimes(1)

    await meetAge({ store_age_check: true })
    expect(mockStoreSays).toHaveBeenCalledTimes(2)
  })
})

describe('leaveThisPhone', () => {
  it('signs out even when the pushes could not be stopped', async () => {
    mockForgetPush.mockRejectedValue(new Error('offline'))
    await leaveThisPhone()
    expect(mockDid).toEqual(['signed out'])
  })
})

describe('led', () => {
  it('comes back to the screen it left while signing up, once their age is confirmed', () => {
    expect(led('confirm_first', false)).toBe(true)
    expect(mockPush.mock.calls).toEqual([['/confirm-age']])
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it.each(['too_young', 'withdrawn'] as const)('never comes back from %s', (answer) => {
    expect(led(answer, false)).toBe(true)
    expect(mockReplace).toHaveBeenCalledTimes(1)
    expect(mockPush).not.toHaveBeenCalled()
  })

  it.each(['old_enough', 'unknown'] as const)('goes nowhere for %s', (answer) => {
    expect(led(answer, false)).toBe(false)
    expect(mockReplace).not.toHaveBeenCalled()
  })
})
{%- if cookiecutter.offline != "excluded" %}

it.each([
  ['deletes the copy to work offline from once signed out', async () => void mockDid.push('forgot the copy')],
  ['signs out even when it could not be deleted', () => Promise.reject(new Error('locked'))],
])('%s', async (_, forget) => {
  mockForgetCopy.mockImplementation(forget)
  await leaveThisPhone()
  expect(mockForgetCopy).toHaveBeenCalledTimes(1)
  expect(mockDid.slice(0, 2)).toEqual(['forgot pushes', 'signed out'])
})
{%- endif %}
