import { createPasskey, getPasskey, passkeysSupported } from '@/lib/passkeys'

const mockCreate = jest.fn()
const mockGet = jest.fn()
const mockIsSupported = jest.fn()
jest.mock('react-native-passkey', () => ({
  Passkey: {
    create: (request: unknown) => mockCreate(request),
    get: (request: unknown) => mockGet(request),
    isSupported: () => mockIsSupported(),
  },
}))

const OPTIONS = { publicKey: { challenge: 'abc', rpId: 'example.test' } }
const CANCELLED = { error: 'UserCancelled', message: 'The user cancelled the request.' }

describe('passkeys', () => {
  beforeEach(() => jest.clearAllMocks())

  it.each([
    ['supported', () => mockIsSupported.mockReturnValue(true), true],
    ['unsupported', () => mockIsSupported.mockReturnValue(false), false],
    [
      'without the native module, as in Expo Go',
      () =>
        mockIsSupported.mockImplementation(() => {
          throw new Error('no native module')
        }),
      false,
    ],
  ])('says whether the device has passkeys: %s', (_, arrange, expected) => {
    arrange()
    expect(passkeysSupported()).toBe(expected)
  })

  it.each([
    ['createPasskey', createPasskey, mockCreate],
    ['getPasskey', getPasskey, mockGet],
  ])('%s hands the platform WebAuthn options unchanged and returns its answer', async (_, call, platform) => {
    platform.mockResolvedValue({ id: 'credential' })
    expect(await call(OPTIONS)).toEqual({ id: 'credential' })
    expect(platform).toHaveBeenCalledWith(OPTIONS.publicKey)
  })

  it.each([
    ['createPasskey', createPasskey, mockCreate],
    ['getPasskey', getPasskey, mockGet],
  ])('%s answers null when they dismiss the sheet, and throws anything else', async (_, call, platform) => {
    platform.mockRejectedValueOnce(CANCELLED)
    expect(await call(OPTIONS)).toBeNull()
    for (const failure of [{ error: 'NotSupported', message: 'no' }, new Error('broken'), null, 'broken']) {
      platform.mockRejectedValueOnce(failure)
      await expect(call(OPTIONS)).rejects.toBe(failure)
    }
  })
})
