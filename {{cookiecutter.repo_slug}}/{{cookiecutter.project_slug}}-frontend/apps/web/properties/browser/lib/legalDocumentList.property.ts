import { test } from '@fast-check/vitest'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

vi.unmock('@/lib/legalDocumentList')

const state = vi.hoisted(() => ({ on: true, answer: undefined as unknown, asked: [] as string[] }))
vi.mock('@/config/public', () => ({
  CONFIG: {
    get LEGAL_DOCUMENTS() {
      return { ENABLED: state.on }
    },
  },
}))
vi.mock('@/lib/serverApi', () => ({
  serverApi: async () => ({
    legalDocuments: async (language: string) => {
      state.asked.push(language)
      return { data: state.answer }
    },
  }),
}))
vi.mock('@/lib/getSession', () => ({ getLanguage: async () => 'en' }))

const { legalDocument, legalDocuments } = await import('@/lib/legalDocumentList')

const SLUG = fc.stringMatching(/^[a-z][a-z-]{0,15}$/)
const DECLARED = fc.uniqueArray(fc.record({ key: SLUG, title: fc.string(), discloses_storage: fc.boolean() }), {
  selector: ({ key }) => key,
  maxLength: 4,
})

describe('the legal documents', () => {
  test.prop([fc.boolean(), fc.option(DECLARED, { nil: undefined }), SLUG], {
    // Off, and an answer that never came, pinned: each is one draw in many.
    examples: [
      [false, [], 'terms-of-service'],
      [true, undefined, 'terms-of-service'],
    ],
  })("are the backend's answer while they are on, and none while off or unanswered", async (on, declared, slug) => {
    Object.assign(state, { on, answer: declared, asked: [] })

    const listed = on ? (declared ?? []) : []
    expect(await legalDocuments()).toEqual(listed)
    expect(await legalDocument(slug)).toEqual(listed.find(({ key }) => key === slug))
    // Outside a request React's cache keeps nothing, so each call asks; off, none does.
    expect(state.asked).toEqual(on ? ['en', 'en'] : [])
  })
})
