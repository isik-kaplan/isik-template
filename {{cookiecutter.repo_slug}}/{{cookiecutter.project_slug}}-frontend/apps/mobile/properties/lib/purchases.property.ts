import { entitlementMapping, heldFeatures, store, unlock } from '@/lib/purchases'

import fc from 'fast-check'

const mockFeatures = jest.fn()
jest.mock('@/lib/api', () => ({ getApi: () => ({ features: () => mockFeatures() }) }))
const mockUnlock = jest.fn()
jest.mock('@isikk/core/purchases', () => ({
  ...jest.requireActual('@isikk/core/purchases'),
  unlockAfterPurchase: (options: unknown) => mockUnlock(options),
}))

const name = fc.stringMatching(/^[a-z][a-z0-9_]{0,9}$/)

describe('the purchases a build makes', () => {
  afterAll(() => {
    delete process.env.EXPO_PUBLIC_BILLING_ENTITLEMENTS
  })

  it('maps entitlements as the backend reads its pairs, keeping the last of a name and dropping what is no pair', () => {
    fc.assert(
      fc.property(
        fc.array(fc.tuple(name, name)),
        fc.array(fc.constantFrom('', 'broken', '=lost', 'gone=', ' ')),
        fc.boolean(),
        (pairs, junk, unset) => {
          const written = [...pairs.map(([entitlement, feature]) => ` ${entitlement} = ${feature} `), ...junk]
          if (unset) delete process.env.EXPO_PUBLIC_BILLING_ENTITLEMENTS
          else process.env.EXPO_PUBLIC_BILLING_ENTITLEMENTS = written.join(',')

          expect(entitlementMapping()).toEqual(unset ? {} : Object.fromEntries(pairs))
        }
      ),
      // A build that names no entitlement at all, whatever the seed draws.
      { examples: [[[], [], true]] }
    )
  })

  it('holds exactly the features the backend says are in force, and unlocks through the store by that mapping', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.uniqueArray(fc.record({ name, held: fc.boolean() }), { selector: (f) => f.name }),
        async (features) => {
          mockFeatures.mockResolvedValue({ data: features })
          expect(await heldFeatures()).toEqual(features.filter((f) => f.held).map((f) => f.name))

          const onFeatures = jest.fn()
          mockUnlock.mockResolvedValue({ features: [], confirmed: true })
          await unlock(onFeatures)
          expect(mockUnlock).toHaveBeenLastCalledWith({
            provider: store,
            mapping: entitlementMapping(),
            fetchFeatures: heldFeatures,
            onFeatures,
          })
        }
      )
    )
  })

  it('takes no answer from the backend as holding nothing', async () => {
    mockFeatures.mockResolvedValue({ data: undefined })

    expect(await heldFeatures()).toEqual([])
  })
})
