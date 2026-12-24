// @vitest-environment node
// Node's FormData, as a browser's: jsdom's is one Node's Request can't send as multipart.
import { Api } from '../client'
import { idempotencyKey, ifMatch } from '@isikk/core'
import { describe, expect, it, vi } from 'vitest'

const WRITE = { ...ifMatch('"3"'), ...idempotencyKey('the-key') }

function asking() {
  const baseFetch = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))
  const api = new Api('https://api.example.test', { baseFetch })
  return { api, request: () => baseFetch.mock.calls[0][0] as Request }
}

describe("Api's photos", () => {
  it("sends the signed-in person's as a form, against the version given and under its key", async () => {
    const { api, request } = asking()

    await api.setPhoto(new File(['png'], 'me.png', { type: 'image/png' }), WRITE)

    expect([request().method, request().url]).toEqual(['PUT', 'https://api.example.test/v0/users/me/photo/'])
    expect([request().headers.get('If-Match'), request().headers.get('Idempotency-Key')]).toEqual(['"3"', 'the-key'])
    const sent = (await request().formData()).get('photo') as File
    expect([sent.name, await sent.text()]).toEqual(['me.png', 'png'])
  })

  it.each([
    ['their own', (api: Api) => api.removePhoto(WRITE), '/v0/users/me/photo/'],
    ["somebody else's", (api: Api) => api.removePhotoOf('u2', WRITE), '/v0/users/u2/photo/'],
  ])('removes %s against the version given and under its key', async (_whose, remove, path) => {
    const { api, request } = asking()

    await remove(api)

    expect([request().method, request().url]).toEqual(['DELETE', `https://api.example.test${path}`])
    expect([request().headers.get('If-Match'), request().headers.get('Idempotency-Key')]).toEqual(['"3"', 'the-key'])
  })
})
