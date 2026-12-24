import { getCredential } from '@isikk/core/webauthn'

/** What the browser's passkey prompt answers `options` with, or null once it is dismissed. */
export async function askForAssertion(options: PublicKeyCredentialRequestOptionsJSON) {
  try {
    return await getCredential(options)
  } catch {
    // Dismissing the browser's prompt is a way back to the other factors, not a failed attempt.
    return null
  }
}
