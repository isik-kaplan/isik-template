import { errorsOf, pendingFlow } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

/** Whether an emailed link's key was taken. Done but not signed in answers 401 with no errors; only a bad key
 *  carries them. A request that never got there answers 503, which is no success. */
export function linkTaken(response: Response, error: unknown): boolean {
  return response.status === 200 || (response.status === 401 && !errorsOf(error)?.length)
}

/** Where a taken link leads: in when it signed somebody in, else the step it left pending, else to log in. */
export function afterLink(response: Response, error: unknown): string {
  if (response.status === 200) return '/(authenticated)/home'
  if (pendingFlow(error, 'verify_phone')) return '/verify-phone'
  if (pendingFlow(error, 'mfa_authenticate')) return '/two-factor'
  return '/login'
}
