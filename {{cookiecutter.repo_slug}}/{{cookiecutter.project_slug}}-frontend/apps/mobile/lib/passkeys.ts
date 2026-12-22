import { Passkey } from 'react-native-passkey'

type Credential = Record<string, unknown>

/** WebAuthn's own options, as allauth hands them over; the platform's passkey sheet takes them unchanged. */
type Options = { publicKey: unknown }

function cancelled(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'error' in error && error.error === 'UserCancelled')
}

/** Only on a dev-client or store build, and only where the platform has a passkey manager. */
export function passkeysSupported(): boolean {
  try {
    return Passkey.isSupported()
  } catch {
    // Expo Go has no native module.
    return false
  }
}

/** A new passkey for allauth to keep, or null when they dismissed the sheet. Throws when the platform couldn't. */
export async function createPasskey(options: Options): Promise<Credential | null> {
  try {
    return (await Passkey.create(options.publicKey as Parameters<typeof Passkey.create>[0])) as unknown as Credential
  } catch (error) {
    if (cancelled(error)) return null
    throw error
  }
}

/** An existing passkey's answer to allauth's challenge, or null when they dismissed the sheet. */
export async function getPasskey(options: Options): Promise<Credential | null> {
  try {
    return (await Passkey.get(options.publicKey as Parameters<typeof Passkey.get>[0])) as unknown as Credential
  } catch (error) {
    if (cancelled(error)) return null
    throw error
  }
}
