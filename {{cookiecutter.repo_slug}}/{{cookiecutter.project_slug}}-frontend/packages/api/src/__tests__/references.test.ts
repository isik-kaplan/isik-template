// @vitest-environment node
import { Api } from '../client'
import { describe, expect, it, vi } from 'vitest'

describe('references', () => {
  const FIELD = 'documents.DocumentText.body'
  const asking = (answer: Response) => {
    const baseFetch = vi.fn<typeof fetch>(async () => answer)
    const find = new Api('https://api.example.test', { baseFetch }).references(FIELD)
    const asked = () => {
      const [input] = baseFetch.mock.calls[0]
      return decodeURIComponent((input instanceof Request ? input.url : String(input)).split('.test')[1])
    }
    return { find, asked }
  }
  const { signal } = new AbortController()

  it('reads the kinds a field takes, and one row each way it is shown', async () => {
    const kinds = asking(Response.json([{ kind: 'document' }]))
    expect(await kinds.find.kinds()).toEqual([{ kind: 'document' }])
    expect(kinds.asked()).toBe(`/v0/references/?field=${FIELD}`)

    const target = asking(Response.json({ shows: [] }))
    expect(await target.find.target('document', 'd1')).toEqual({ shows: [] })
    expect(target.asked()).toBe(`/v0/references/document/d1/?field=${FIELD}`)
  })

  it('searches the kinds asked for, each filter under its kind, from the cursor where there is one', async () => {
    const first = asking(Response.json({ groups: [] }))
    const query = { query: 'pri', kinds: ['document', 'person'], cursor: null, filters: {}, signal }
    expect(await first.find.search(query)).toEqual({ groups: [] })
    expect(first.asked()).toBe(`/v0/references/search/?field=${FIELD}&q=pri&kind=document&kind=person`)

    const next = asking(Response.json({ groups: [] }))
    await next.find.search({ ...query, kinds: ['person'], cursor: 'c1', filters: { person: { team: ['a', 'b'] } } })
    expect(next.asked()).toBe(
      `/v0/references/search/?field=${FIELD}&q=pri&kind=person&cursor=c1&person.team=a&person.team=b`
    )
  })

  it('asks what typed texts name, in parts the server takes', async () => {
    const baseFetch = vi.fn<typeof fetch>(async () => Response.json({ matches: [] }))
    const find = new Api('https://api.example.test', { baseFetch }).references(FIELD)
    expect(await find.typed(['ORD-1', 'ORD-2'], signal)).toEqual({ matches: [] })

    const [input, init] = baseFetch.mock.calls[0]
    const request = new Request(input, init)
    expect([request.method, decodeURIComponent(request.url.split('.test')[1])]).toEqual([
      'POST',
      `/v0/references/typed/?field=${FIELD}`,
    ])
    expect(await request.json()).toEqual({ texts: ['ORD-1', 'ORD-2'] })
    expect(find.typedLimit).toBe(100)
  })

  it('throws on a refusal, so the picker can offer to try again', async () => {
    const { find } = asking(Response.json({ detail: 'No.' }, { status: 403 }))

    await expect(find.kinds()).rejects.toThrow('The reference search answered 403.')
  })
})
