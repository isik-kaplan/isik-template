import { signInWithApple, signInWithGoogle } from '@/lib/nativeSignIn'

import { GoogleSignin } from '@react-native-google-signin/google-signin'
import * as AppleAuthentication from 'expo-apple-authentication'
import { randomUUID } from 'expo-crypto'
import { AppState, Linking, Platform } from 'react-native'

const mockCollect = jest.fn()
jest.mock('@/lib/session', () => ({
  getAuthApi: () => ({ appleTokenFromBrowser: (...args: unknown[]) => mockCollect(...args) }),
}))
jest.mock('expo-crypto', () => ({
  ...jest.requireActual('expo-crypto'),
  randomUUID: jest.fn(),
  digestStringAsync: jest.fn(async (algorithm: string, text: string, { encoding }: { encoding: 'base64' }) =>
    jest.requireActual('node:crypto').createHash(algorithm.replace('-', '')).update(text).digest(encoding)
  ),
}))
jest.mock('expo-apple-authentication', () => ({
  signInAsync: jest.fn(),
  AppleAuthenticationScope: { EMAIL: 'EMAIL' },
}))

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: { configure: jest.fn(), hasPlayServices: jest.fn(), signIn: jest.fn() },
}))

describe('signInWithGoogle', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web.apps.googleusercontent.com'
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = 'ios.apps.googleusercontent.com'
  })

  afterEach(() => {
    delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID
    delete process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID
  })

  it("asks Google for a token for the backend's own client, through this platform's", async () => {
    ;(GoogleSignin.signIn as jest.Mock).mockResolvedValue({ type: 'cancelled' })
    await signInWithGoogle()
    expect(GoogleSignin.configure).toHaveBeenCalledWith({
      webClientId: 'web.apps.googleusercontent.com',
      iosClientId: 'ios.apps.googleusercontent.com',
    })
  })

  it('checks for Play Services before signing in', async () => {
    ;(GoogleSignin.signIn as jest.Mock).mockResolvedValue({
      type: 'success',
      data: { idToken: 't', user: { id: 'u' } },
    })
    await signInWithGoogle()
    expect(GoogleSignin.hasPlayServices).toHaveBeenCalled()
  })

  it("returns the id token with the backend's client id, not the person's", async () => {
    ;(GoogleSignin.signIn as jest.Mock).mockResolvedValue({
      type: 'success',
      data: { idToken: 'the-id-token', user: { id: 'the-google-account' } },
    })
    const result = await signInWithGoogle()
    expect(result).toEqual({
      provider: 'google',
      token: { id_token: 'the-id-token', client_id: 'web.apps.googleusercontent.com' },
    })
  })

  it('returns null when the picker is cancelled', async () => {
    ;(GoogleSignin.signIn as jest.Mock).mockResolvedValue({ type: 'cancelled' })
    const result = await signInWithGoogle()
    expect(result).toBeNull()
  })
})

describe('signInWithApple', () => {
  beforeEach(() => jest.clearAllMocks())

  it('requests the email scope', async () => {
    ;(AppleAuthentication.signInAsync as jest.Mock).mockResolvedValue({ identityToken: 't' })
    await signInWithApple()
    expect(AppleAuthentication.signInAsync).toHaveBeenCalledWith({ requestedScopes: ['EMAIL'] })
  })

  it("signs the server's nonce into the token when given one", async () => {
    ;(AppleAuthentication.signInAsync as jest.Mock).mockResolvedValue({ identityToken: 't' })
    await signInWithApple('the-nonce')
    expect(AppleAuthentication.signInAsync).toHaveBeenCalledWith({ requestedScopes: ['EMAIL'], nonce: 'the-nonce' })
  })

  it('returns the identity token on success', async () => {
    ;(AppleAuthentication.signInAsync as jest.Mock).mockResolvedValue({ identityToken: 'the-identity-token' })
    const result = await signInWithApple()
    expect(result).toEqual({ provider: 'apple', token: { id_token: 'the-identity-token' } })
  })

  it('returns null when the user cancels', async () => {
    ;(AppleAuthentication.signInAsync as jest.Mock).mockRejectedValue({ code: 'ERR_REQUEST_CANCELED' })
    const result = await signInWithApple()
    expect(result).toBeNull()
  })

  it('rethrows any other error', async () => {
    ;(AppleAuthentication.signInAsync as jest.Mock).mockRejectedValue({ code: 'ERR_SOMETHING_ELSE' })
    await expect(signInWithApple()).rejects.toEqual({ code: 'ERR_SOMETHING_ELSE' })
  })

  it('rethrows a non-object error untouched', async () => {
    ;(AppleAuthentication.signInAsync as jest.Mock).mockRejectedValue('boom')
    await expect(signInWithApple()).rejects.toBe('boom')
  })

  it('rethrows a null rejection untouched, without crashing on a property read', async () => {
    ;(AppleAuthentication.signInAsync as jest.Mock).mockRejectedValue(null)
    await expect(signInWithApple()).rejects.toBe(null)
  })
})

describe('signInWithApple on Android', () => {
  const os = Platform.OS
  const ORIGIN = 'https://auth.example.test'
  // Its digest in plain base64 has two or more each of + and /, which a URL cannot carry.
  const SECRET = ['secret-15-', 'second']
  const STATE = 'Ym_FikjSlTjgyytR-mG-zSq6Lo1tsuc_JqtkDR6Ds9w'
  const HOME = `{{ cookiecutter.project_slug }}://apple?state=${STATE}&`
  const open = jest.spyOn(Linking, 'openURL')
  const removed = jest.fn()
  let link: (event: { url: string }) => void
  let appState: (state: string) => void

  /** What the phone does once the browser is open. */
  function then(happens: () => void) {
    open.mockImplementation(async () => happens())
  }

  beforeEach(() => {
    jest.clearAllMocks()
    Platform.OS = 'android'
    process.env.EXPO_PUBLIC_AUTH_ORIGIN = ORIGIN
    ;(randomUUID as jest.Mock).mockReturnValueOnce(SECRET[0]).mockReturnValueOnce(SECRET[1])
    jest.spyOn(Linking, 'addEventListener').mockImplementation(((name: string, listener: typeof link) => {
      expect(name).toBe('url')
      link = listener
      return { remove: () => removed('link') }
    }) as never)
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((name: string, listener: typeof appState) => {
      expect(name).toBe('change')
      appState = listener
      return { remove: () => removed('app state') }
    }) as never)
    mockCollect.mockResolvedValue({ data: { status: 200, data: { id_token: 'the-token' } } })
  })
  afterEach(() => {
    Platform.OS = os
    ;(randomUUID as jest.Mock).mockReset()
  })

  it('asks in the browser and collects the token with its secret and the code brought home', async () => {
    then(() => {
      appState('background')
      link({ url: `${HOME}code=the-code` })
      appState('active')
    })

    expect(await signInWithApple()).toEqual({ provider: 'apple', token: { id_token: 'the-token' } })

    expect(open.mock.calls).toEqual([[`${ORIGIN}/v0/app/auth/provider/apple/authorize?state=${STATE}`]])
    expect(mockCollect.mock.calls).toEqual([[{ secret: SECRET.join(''), code: 'the-code' }]])
    expect(AppleAuthentication.signInAsync).not.toHaveBeenCalled()
    expect(removed.mock.calls).toEqual([['link'], ['app state']])
  })

  it.each([
    ["cancel on Apple's page", () => link({ url: `${HOME}error=cancelled` })],
    ['come back without an answer', () => appState('active')],
    [
      'come back by a link to another sign-in',
      () => {
        link({ url: '{{ cookiecutter.project_slug }}://apple?state=another&code=c' })
        appState('active')
      },
    ],
  ])('returns null when they %s', async (_, happens) => {
    then(happens)

    expect(await signInWithApple()).toBeNull()
    expect(mockCollect).not.toHaveBeenCalled()
    expect(removed).toHaveBeenCalledTimes(2)
  })

  it('fails when Apple answered without a token, or the server has none for it', async () => {
    then(() => link({ url: `${HOME}error=failed` }))
    await expect(signInWithApple()).rejects.toThrow('Apple gave no sign-in')
    expect(mockCollect).not.toHaveBeenCalled()
    ;(randomUUID as jest.Mock).mockReturnValueOnce(SECRET[0]).mockReturnValueOnce(SECRET[1])
    then(() => link({ url: `${HOME}code=c` }))
    mockCollect.mockResolvedValue({ data: undefined, error: { status: 404 } })
    await expect(signInWithApple()).rejects.toThrow('Apple gave no sign-in')
  })

  it('stops listening and fails when no browser opens', async () => {
    open.mockRejectedValue(new Error('no browser'))

    await expect(signInWithApple()).rejects.toThrow('no browser')
    expect(removed).toHaveBeenCalledTimes(2)
  })
})
