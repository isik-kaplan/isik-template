import { entitlementMapping, heldFeatures, store, unlock } from '@/lib/purchases'

const mockFeatures = jest.fn()
jest.mock('@/lib/api', () => ({ getApi: () => ({ features: () => mockFeatures() }) }))
const mockUnlock = jest.fn()
const mockConfigure = jest.fn()
jest.mock('react-native-purchases', () => ({
  __esModule: true,
  default: { configure: (...args: unknown[]) => mockConfigure(...args) },
}))
jest.mock('@isikk/core/purchases', () => ({
  ...jest.requireActual('@isikk/core/purchases'),
  unlockAfterPurchase: (...args: unknown[]) => mockUnlock(...args),
}))

describe('purchases', () => {
  const before = process.env.EXPO_PUBLIC_BILLING_ENTITLEMENTS
  afterEach(() => {
    if (before === undefined) delete process.env.EXPO_PUBLIC_BILLING_ENTITLEMENTS
    else process.env.EXPO_PUBLIC_BILLING_ENTITLEMENTS = before
  })

  it('reads the entitlements as the backend does, skipping anything that is not a pair', () => {
    process.env.EXPO_PUBLIC_BILLING_ENTITLEMENTS = 'pro = pro, plus=extra,broken,=lost,gone='

    expect(entitlementMapping()).toEqual({ pro: 'pro', plus: 'extra' })
  })

  it('maps nothing when the build names no entitlement', () => {
    delete process.env.EXPO_PUBLIC_BILLING_ENTITLEMENTS

    expect(entitlementMapping()).toEqual({})
  })

  it('holds only the features the backend says are in force', async () => {
    mockFeatures.mockResolvedValue({
      data: [
        { name: 'pro', held: true },
        { name: 'beta', held: false },
      ],
    })
    expect(await heldFeatures()).toEqual(['pro'])

    mockFeatures.mockResolvedValue({ data: undefined })
    expect(await heldFeatures()).toEqual([])
  })

  it('unlocks through the store, by the build mapping, until the backend holds the same', async () => {
    process.env.EXPO_PUBLIC_BILLING_ENTITLEMENTS = 'pro=pro'
    const onFeatures = jest.fn()
    mockUnlock.mockResolvedValue({ features: ['pro'], confirmed: true })

    expect(await unlock(onFeatures)).toEqual({ features: ['pro'], confirmed: true })
    expect(mockUnlock).toHaveBeenCalledWith({
      provider: store,
      mapping: { pro: 'pro' },
      fetchFeatures: heldFeatures,
      onFeatures,
    })
  })

  it("signs RevenueCat in with this platform's key from the build", async () => {
    process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY = 'appl_key'
    try {
      let fresh: typeof import('@/lib/purchases') | undefined
      // The keys are read as the module loads.
      jest.isolateModules(() => {
        fresh = jest.requireActual<typeof import('@/lib/purchases')>('@/lib/purchases')
      })
      expect(await fresh?.store.configure('7')).toBe(true)
      expect(mockConfigure).toHaveBeenCalledWith({ apiKey: 'appl_key', appUserID: '7' })
    } finally {
      delete process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY
    }
  })
})
