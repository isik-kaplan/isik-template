// EXPO_PUBLIC_BILLING_ENABLED, the backend's BILLING__ENABLED; unset, the answer given at generation. Off, the
// profile offers no membership.
export function billingIsOn(): boolean {
  return (process.env.EXPO_PUBLIC_BILLING_ENABLED ?? '{{ "true" if cookiecutter.billing == "on" else "false" }}') === 'true'
}
