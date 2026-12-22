import { INVITATION_HEADER, carriedInvitation, carryInvitation, dropInvitation } from '@/lib/invitation'

import * as SecureStore from 'expo-secure-store'

jest.mock('expo-secure-store', () => {
  const kept = new Map<string, string>()
  return {
    getItemAsync: jest.fn(async (key: string) => kept.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => void kept.set(key, value)),
    deleteItemAsync: jest.fn(async (key: string) => void kept.delete(key)),
  }
})

describe('the carried invitation', () => {
  it('is kept, encrypted, from accepting until it is let go', async () => {
    expect(await carriedInvitation()).toBeNull()

    await carryInvitation('the-token')
    expect(await carriedInvitation()).toBe('the-token')
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('invitation_token', 'the-token')

    await dropInvitation()
    expect(await carriedInvitation()).toBeNull()
  })

  it('is sent in the header the backend reads it from', () => {
    expect(INVITATION_HEADER).toBe('X-Invitation-Token')
  })
})
