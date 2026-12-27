import { expect } from '@playwright/test'

const MAILPIT_URL = 'http://mailpit:8025'

type MailpitMessageSummary = { ID: string }
type MailpitSearchResponse = { messages: MailpitMessageSummary[] }
type MailpitMessage = { Text: string; HTML: string }

async function emailsTo(address: string): Promise<MailpitMessageSummary[]> {
  const response = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`)
  return ((await response.json()) as MailpitSearchResponse).messages
}

export async function waitForEmailCount(address: string, count: number): Promise<void> {
  await expect(async () => expect(await emailsTo(address)).toHaveLength(count)).toPass({ timeout: 10_000 })
}

export async function waitForLatestEmailTo(address: string): Promise<MailpitMessage> {
  await expect(async () => {
    const response = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`)
    const data = (await response.json()) as MailpitSearchResponse
    expect(data.messages.length).toBeGreaterThan(0)
  }).toPass({ timeout: 10_000 })

  const response = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`)
  const data = (await response.json()) as MailpitSearchResponse
  // Most recent first.
  const messageResponse = await fetch(`${MAILPIT_URL}/api/v1/message/${data.messages[0].ID}`)
  return (await messageResponse.json()) as MailpitMessage
}

/** The link in the newest email, waiting for it while the newest is still an earlier one without it. */
export async function extractLinkFromEmail(address: string, pathPrefix: string): Promise<string> {
  const link = new RegExp(`https?://[^\\s"'<>]*${pathPrefix.replace(/\//g, '\\/')}[^\\s"'<>]*`)
  let found: string | undefined
  await expect(async () => {
    const message = await waitForLatestEmailTo(address)
    found = (message.Text || message.HTML).match(link)?.[0]
    expect(found, `a link matching "${pathPrefix}" in the newest email to ${address}`).toBeTruthy()
  }).toPass({ timeout: 10_000 })
  return found!
}

export async function clearMailbox(): Promise<void> {
  await fetch(`${MAILPIT_URL}/api/v1/messages`, { method: 'DELETE' })
}
