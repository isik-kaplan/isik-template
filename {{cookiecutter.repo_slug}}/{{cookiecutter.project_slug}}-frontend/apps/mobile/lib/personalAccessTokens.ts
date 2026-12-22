// EXPO_PUBLIC_PERSONAL_ACCESS_TOKENS_ENABLED, the backend's PERSONAL_ACCESS_TOKENS__ENABLED; unset, the answer given
// at generation. Off, the profile offers no tokens.
export function personalAccessTokensAreOn(): boolean {
  return (process.env.EXPO_PUBLIC_PERSONAL_ACCESS_TOKENS_ENABLED ?? '{{ "true" if cookiecutter.personal_access_tokens == "on" else "false" }}') === 'true'
}
