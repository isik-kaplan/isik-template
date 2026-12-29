import { expect, test } from '@playwright/test'

import { login, signUpAndVerify } from '../helpers'

// Fourteen hours from UTC, so nothing written in that passes for this.
const ZONE = 'Pacific/Kiritimati'
test.use({ timezoneId: ZONE })

test("the server writes times in the browser's own time zone, once it has seen the browser", async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && message.text().includes('ydrat')) errors.push(message.text())
  })
  const username = `zone-${Date.now()}`
  const password = 'correct-horse-battery-staple'
  await signUpAndVerify(page, username, `${username}@example.test`, password)
  await login(page, username, password)
  await expect(page.getByText(`Signed in as ${username}.`)).toBeVisible()

  await page.goto('/profile/activity')
  const drawn = await (await page.request.get('/profile/activity')).text()

  const written = page.getByText(/^\d{1,2}:\d{2}\s[AP]M$/)
  const times = await written.allTextContents()
  expect(times.length).toBeGreaterThan(0)
  const now = new Date()
  const hours = [0, 1].map((ago) =>
    new Date(now.getTime() - ago * 3_600_000).toLocaleTimeString('en-US', { hour: 'numeric', timeZone: ZONE })
  )
  const [hour, half] = hours[0].split(/\s/)
  const [before, beforeHalf] = hours[1].split(/\s/)
  expect(times[0]).toMatch(new RegExp(`^(${hour}:\\d{2}\\s${half}|${before}:\\d{2}\\s${beforeHalf})$`))
  // In the HTML itself, before any script of the page has run.
  for (const time of times) expect(drawn).toContain(time)
  expect(errors).toEqual([])
})
