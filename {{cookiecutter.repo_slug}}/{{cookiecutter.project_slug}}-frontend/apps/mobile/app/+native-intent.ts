import { APPLE_RETURN } from '@/lib/socialProviders'

/** Apple's answer is for the sign-in waiting on it (lib/nativeSignIn.ts), not a screen. An app the phone closed
 * meanwhile starts afresh. */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  if (!path.startsWith(`${APPLE_RETURN}?`)) return path
  return initial ? '/' : null
}
