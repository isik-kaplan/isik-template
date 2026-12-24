import { expect, test } from '@playwright/test'

import { login, signUpAndVerify } from '../helpers'

// CI runs this behind the TLS proxy too, where the page is https but nginx inside the network is plain http
// (docs/tls.md, "How the frontend reaches the backend"): those pages only render signed in if the frontend's own
// server-side session check gets through. Directly against nginx it is an ordinary sign-in.
test('a page that reads the session server-side renders for the person signed in', async ({
  browser,
  context,
  page,
  baseURL,
}) => {
  const username = `proxied-${Date.now()}`
  const password = 'correct-horse-battery-staple'
  // Signed in over plain http: the browser's own calls to auth. are not what this is about, and the e2e proxy's
  // certificate is not one they get through. The session it gives is the one the https pages are then read with.
  const plain = new URL(baseURL!)
  plain.protocol = 'http:'
  plain.port = ''
  const direct = await browser.newContext({ baseURL: plain.origin })
  const signingIn = await direct.newPage()
  await signUpAndVerify(signingIn, username, `${username}@example.test`, password)
  await login(signingIn, username, password)
  await expect(signingIn.getByText(`Signed in as ${username}.`)).toBeVisible()
  await context.addCookies(await direct.cookies())
  await direct.close()

  // Both read the session on the server: the home page names who is signed in, and a profile page sends anybody
  // else to log in.
  await page.goto('/')
  await expect(page.getByText(`Signed in as ${username}.`)).toBeVisible()
  await page.goto('/profile/details')
  await expect(page).toHaveURL('/profile/details')
})
