import { keepDraft, takeDraft } from '@/lib/drafts'

describe('drafts', () => {
  it('hands a draft back once, to its own screen alone, and keeps only the newest', () => {
    expect(takeDraft('new')).toBeUndefined()

    keepDraft('new', { name: 'Reader' })
    expect(takeDraft('other')).toBeUndefined()
    expect(takeDraft('new')).toEqual({ name: 'Reader' })
    expect(takeDraft('new')).toBeUndefined()

    keepDraft('new', 1)
    keepDraft('other', 2)
    expect(takeDraft('new')).toBeUndefined()
    expect(takeDraft('other')).toBe(2)
  })
})
