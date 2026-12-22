import * as SecureStore from 'expo-secure-store'

const KEY = 'invitation_token'

// The header the backend reads an invitation from when there is no session to carry it, as an app has none yet.
export const INVITATION_HEADER = 'X-Invitation-Token'

/** Carries an accepted invitation into this phone's signup, by password or provider. */
export async function carryInvitation(token: string): Promise<void> {
  await SecureStore.setItemAsync(KEY, token)
}

export async function carriedInvitation(): Promise<string | null> {
  return SecureStore.getItemAsync(KEY)
}

/** Once somebody is signed in, the invitation is spent or no longer theirs to use. */
export async function dropInvitation(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY)
}
