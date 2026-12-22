// EXPO_PUBLIC_OAUTH_PROVIDER_MODE, the backend's OAUTH_PROVIDER__MODE; unset, the answer given at generation. Off, no
// app can be let in, so the profile lists none.
export function applicationsAreOn(): boolean {
  return (process.env.EXPO_PUBLIC_OAUTH_PROVIDER_MODE ?? '{{ cookiecutter.oauth_provider }}') !== 'off'
}
