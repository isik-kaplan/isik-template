import { passkeysSupported } from '@/lib/passkeys'

import fc from 'fast-check'
import { Passkey } from 'react-native-passkey'

jest.mock('react-native-passkey', () => ({ Passkey: { isSupported: jest.fn(), create: jest.fn(), get: jest.fn() } }))

describe('passkeys on this device', () => {
  it('are offered only where the platform says it has them, and never without the native module', () => {
    fc.assert(
      fc.property(fc.constantFrom('yes', 'no', 'no native module'), (device) => {
        jest.mocked(Passkey.isSupported).mockImplementation(() => {
          if (device === 'no native module') throw new Error('Expo Go')
          return device === 'yes'
        })
        expect(passkeysSupported()).toBe(device === 'yes')
      })
    )
  })
})
