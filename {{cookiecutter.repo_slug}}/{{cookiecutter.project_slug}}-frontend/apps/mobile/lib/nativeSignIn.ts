import { authOrigin } from './config'
import { getAuthApi } from './session'
import { APPLE_RETURN } from './socialProviders'
import { GoogleSignin } from '@react-native-google-signin/google-signin'
import * as AppleAuthentication from 'expo-apple-authentication'
import { CryptoDigestAlgorithm, CryptoEncoding, digestStringAsync, randomUUID } from 'expo-crypto'
import { AppState, Linking, Platform } from 'react-native'

export type ProviderToken = { provider: 'google' | 'apple'; token: Record<string, unknown> }

/** Neither SDK works in Expo Go: both need a dev-client build and real credentials. */
export async function signInWithGoogle(): Promise<ProviderToken | null> {
  // The backend's own Google client, OAUTH__GOOGLE__CLIENT_ID: the token Google gives is then for it, which the
  // backend checks. The iOS client only lets this app open Google's picker; Android's is found by package.
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID
  GoogleSignin.configure({ webClientId, iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID })
  await GoogleSignin.hasPlayServices()
  const response = await GoogleSignin.signIn()
  // A cancelled picker resolves rather than rejects.
  if (response.type === 'cancelled') return null
  return { provider: 'google', token: { id_token: response.data.idToken, client_id: webClientId } }
}

/** `nonce`, when proving it is them again: the server's, which Apple signs into the token. Only the iPhone's sheet
 * proves it. */
export async function signInWithApple(nonce?: string): Promise<ProviderToken | null> {
  if (Platform.OS !== 'ios') return signInWithAppleInBrowser()
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
      ...(nonce ? { nonce } : {}),
    })
    return { provider: 'apple', token: { id_token: credential.identityToken } }
  } catch (error) {
    // Unlike Google's, Apple's SDK rejects on cancellation.
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ERR_REQUEST_CANCELED') return null
    throw error
  }
}

/** Apple has no SDK for Android, so its page is opened in the browser. The answer comes home as a link carrying a
 * code, never the token: the server gives that only for the code and the secret `state` was made from. */
async function signInWithAppleInBrowser(): Promise<ProviderToken | null> {
  const secret = `${randomUUID()}${randomUUID()}`
  const digest = await digestStringAsync(CryptoDigestAlgorithm.SHA256, secret, { encoding: CryptoEncoding.BASE64 })
  const state = digest.replace(/\+/g, '-').replace(/\//g, '_').replace('=', '')
  const answer = await answerFromBrowser(
    `${authOrigin()}/v0/app/auth/provider/apple/authorize?state=${state}`,
    `${APPLE_RETURN}?state=${state}&`
  )
  if (answer === null || answer === 'error=cancelled') return null
  if (!answer.startsWith('code=')) throw new Error('Apple gave no sign-in')
  const code = answer.slice('code='.length)
  const { data } = await getAuthApi().appleTokenFromBrowser({ secret, code })
  if (!data) throw new Error('Apple gave no sign-in')
  return { provider: 'apple', token: { id_token: data.data.id_token } }
}

/** What follows `home` in the link that brings them back, or null when they come back without one. */
async function answerFromBrowser(url: string, home: string): Promise<string | null> {
  const listeners: { remove: () => void }[] = []
  try {
    const answered = new Promise<string | null>((resolve) => {
      listeners.push(
        Linking.addEventListener('url', (link) => {
          if (link.url.startsWith(home)) resolve(link.url.slice(home.length))
        }),
        // Android delivers the link before it brings the app to the front, so this comes second.
        AppState.addEventListener('change', (now) => {
          if (now === 'active') resolve(null)
        })
      )
    })
    await Linking.openURL(url)
    return await answered
  } finally {
    listeners.forEach((listener) => listener.remove())
  }
}
