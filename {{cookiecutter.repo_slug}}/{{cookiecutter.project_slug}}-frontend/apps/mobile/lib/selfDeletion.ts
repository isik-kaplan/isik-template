// EXPO_PUBLIC_SELF_DELETION, the backend's ACCOUNTS__SELF_DELETION; unset, on. Off, the profile offers no deletion.
export function selfDeletionIsOn(): boolean {
  return (process.env.EXPO_PUBLIC_SELF_DELETION ?? 'true') === 'true'
}
