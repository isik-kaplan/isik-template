import { GoogleSignin } from '@react-native-google-signin/google-signin'
import * as AppleAuthentication from 'expo-apple-authentication'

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

/** `nonce`, when proving it is them again: the server's, which Apple signs into the token. */
export async function signInWithApple(nonce?: string): Promise<ProviderToken | null> {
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
