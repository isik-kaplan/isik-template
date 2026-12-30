import { SESSION_PATH } from '@{{ cookiecutter.repo_slug }}/auth-api'

import Cookies from 'js-cookie'

/** Leaves for `action`, an absolute URL on auth.<domain>, as a real form submission rather than a fetch: it answers with
 *  a redirect to somebody else's site, and a navigation is exempt from CORS. */
export async function postForm(action: string, payload: Record<string, string>, csrfCookieName = 'csrftoken') {
  // A new visitor has no csrftoken cookie yet; the session endpoint sets one, or the first click 403s.
  if (!Cookies.get(csrfCookieName)) {
    await fetch(`${new URL(action).origin}${SESSION_PATH}`, { credentials: 'include' })
  }

  const form = document.createElement('form')
  form.action = action
  form.method = 'POST'
  form.style.display = 'none'

  const fields = { ...payload, csrfmiddlewaretoken: Cookies.get(csrfCookieName) ?? '' }
  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement('input')
    input.type = 'hidden'
    input.name = name
    input.value = value
    form.appendChild(input)
  }

  document.body.appendChild(form)
  form.submit()
}
