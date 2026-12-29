import en from '@/lib/locales/en.json'
import { entitlementMapping, heldFeatures, soldElsewhere, store, unlock } from '@/lib/purchases'

import fc from 'fast-check'
import { Platform } from 'react-native'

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

  it('sends nobody elsewhere for a plan of their own store or of one unknown, and anybody else by words there are', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('ios' as const, 'android' as const),
        fc.constantFrom('', 'APP_STORE', 'PLAY_STORE', 'STRIPE', 'AMAZON'),
        (os, soldBy) => {
          const platform = jest.replaceProperty(Platform, 'OS', os)
          const said = soldElsewhere(soldBy)
          platform.restore()

          const own = { ios: 'APP_STORE', android: 'PLAY_STORE' }[os]
          expect(said === null).toBe(soldBy === '' || soldBy === own)
          if (said) expect(en[said]).toBeTruthy()
        }
      ),
      // Each answer there is, whatever the seed draws.
      {
        examples: [
          ['ios', 'APP_STORE'],
          ['ios', 'PLAY_STORE'],
          ['ios', 'STRIPE'],
        ],
      }
    )
  })
})
