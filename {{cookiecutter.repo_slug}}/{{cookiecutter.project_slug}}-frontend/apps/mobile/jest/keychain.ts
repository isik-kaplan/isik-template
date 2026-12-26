/** expo-secure-store in memory, for the tests that read back what the phone kept. */
export const stored = new Map<string, string>()

export const keychain = {
  getItemAsync: jest.fn(async (key: string) => stored.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => void stored.set(key, value)),
  deleteItemAsync: jest.fn(async (key: string) => void stored.delete(key)),
}
