import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

export type DocumentToAgree = ApiType<'DocumentToAgree'>

// Where people download their data and delete their account.
const LEAVING_PATH = '/profile/details'
// Says the page was opened from the question, so it opens unanswered; without it, it asks as any other page does.
const LEAVING_PARAM = 'unagreed'

/** The way from the question to a part of the page people leave from. It outlasts proving who they are. */
export function leavingHref(part: string): string {
  return `${LEAVING_PATH}?${LEAVING_PARAM}=1#${part}`
}

/** The pages that open without agreeing: signing in or out and proving who they are, the documents themselves and
 *  what else is public, and downloading their data or deleting their account when they came from the question. */
export function mayStayUnagreed(pathname: string, params: URLSearchParams): boolean {
{%- if cookiecutter.oauth_provider != "excluded" %}
  // Under /auth/ too, but it lets an application in: that is going on.
  if (pathname === '/auth/oauth/authorize') return false
{%- endif %}
  if (pathname === LEAVING_PATH) return params.has(LEAVING_PARAM)
  return ['/auth/', '/docs/', '/whats-new', '/too-many-requests'].some((start) => pathname.startsWith(start))
}
