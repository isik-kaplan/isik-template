import { changeTitle, changedFields, pageOf, refusalOf } from '@/lib/offlineChanges'

import { echoKeys } from '../support/translate'
import { describe, expect, it } from 'vitest'

describe('changeTitle', () => {
  it.each([
    ['inbox', 'auth:offlineChangeRead'],
    ['profile', 'auth:offlineChangeProfile'],
    ['notes', 'notes'],
  ])('names a change to %s', (model, title) => {
    expect(changeTitle({ model }, echoKeys)).toBe(title)
  })

  it("takes a change's own words first", () => {
    expect(changeTitle({ model: 'users', label: 'Labels of Jane' }, echoKeys)).toBe('Labels of Jane')
  })
})

describe('changedFields', () => {
  it('names each field, with both values where somebody else changed it too', () => {
    const body = { first_name: 'Ada', last_name: '', username: 'ada', stars: 0 }
    const conflict = { etag: '', current: { first_name: 'Grace', username: null, stars: 5 } }
    expect(changedFields({ body, conflict }, echoKeys)).toEqual([
      { field: 'first_name', label: 'auth:nameFirstNameLabel', mine: 'Ada', theirs: 'Grace' },
      { field: 'last_name', label: 'auth:nameLastNameLabel', mine: '', theirs: '' },
      { field: 'username', label: 'auth:nameUsernameLabel', mine: 'ada', theirs: '' },
      { field: 'stars', label: 'stars', mine: '0', theirs: '5' },
    ])
  })

  it('says a yes, a moment and a rich text in words', () => {
    const doc = (...words: string[]) => ({
      format: 'tiptap',
      doc: {
        type: 'doc',
        content: words.map((text) => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] })),
      },
    })
    const body = {
      open: true,
      starts_at: '2026-05-01T09:30:00Z',
      text: doc('', 'One', 'Two', ''),
      empty: { type: 'doc' },
    }
    const conflict = { etag: '', current: { open: false, starts_at: null, text: doc('One') } }
    expect(changedFields({ body, conflict }, echoKeys).map(({ mine, theirs }) => [mine, theirs])).toEqual([
      ['auth:offlineYes', 'auth:offlineNo'],
      [new Date('2026-05-01T09:30:00Z').toLocaleString(), ''],
      ['One Two', 'One'],
      ['', ''],
    ])
  })

  it('cuts two long texts to where they part', () => {
    const same = 'a'.repeat(300)
    const parts = (mine: string, theirs: string) => {
      const [field] = changedFields(
        { body: { text: mine }, conflict: { etag: '', current: { text: theirs } } },
        echoKeys
      )
      return [field.mine, field.theirs]
    }
    expect(parts(`${same}b`, `${same}c${same}`)).toEqual([
      `…${'a'.repeat(40)}b`,
      `…${'a'.repeat(40)}c${'a'.repeat(159)}…`,
    ])
    expect(parts('x'.repeat(200), 'y'.repeat(200))).toEqual(['x'.repeat(200), 'y'.repeat(200)])
    expect(parts('b'.repeat(201), 'c')).toEqual([`${'b'.repeat(200)}…`, 'c'])
    expect(parts('ab', `ab${same}`)).toEqual(['ab', `ab${'a'.repeat(198)}…`])
    // Either being long is enough, and one that just fits is not.
    const hundred = 'a'.repeat(100)
    expect(parts(same, `${hundred}c`)).toEqual([`…${'a'.repeat(200)}…`, `…${'a'.repeat(40)}c`])
    expect(parts(`${hundred}c`, same)).toEqual([`…${'a'.repeat(40)}c`, `…${'a'.repeat(200)}…`])
    const fits = [`${hundred}${'b'.repeat(100)}`, `${hundred}${'c'.repeat(100)}`] as const
    expect(parts(...fits)).toEqual(fits)
  })
{%- if cookiecutter.legal_documents != "excluded" %}

  it("names a draft's own fields", () => {
    const body = { body: {}, note: '', effective_at: null, requires_reacceptance: true }
    expect(changedFields({ body }, echoKeys).map(({ label }) => label)).toEqual([
      'auth:offlineFieldText',
      'auth:documentsNoteLabel',
      'auth:offlineFieldEffectiveAt',
      'auth:documentsReacceptanceField',
    ])
  })
{%- endif %}

  it('says nothing of when something was read, of labels, or of a change with no fields', () => {
    expect(changedFields({ body: { labels: ['l1'] } }, echoKeys)).toEqual([])
    expect(changedFields({ body: { read_at: 'now' } }, echoKeys)).toEqual([])
    expect(changedFields({}, echoKeys)).toEqual([])
    expect(changedFields({ body: { stars: 1 } }, echoKeys)[0].theirs).toBe('')
  })
})

describe('pageOf', () => {
  it.each([
    ['users', '/people/x'],
{%- if cookiecutter.legal_documents != "excluded" %}
    ['document-versions', '/documents/x'],
{%- endif %}
    ['inbox', null],
  ])('leads to where a change to %s can be seen', (model, page) => {
    expect(pageOf({ model, id: 'x' })).toBe(page)
  })
})

describe('refusalOf', () => {
  it.each([
    ['deleted', { detail: 'Not found.' }, 'auth:offlineRefusedDeleted'],
    ['rejected', { detail: 'Not yours.' }, 'Not yours.'],
    ['rejected', { username: ['Taken.'] }, 'Taken.'],
    ['revoked', undefined, 'auth:offlineRefused'],
  ] as const)('says why a %s change was not taken: %j', (reason, errors, said) => {
    expect(refusalOf({ reason, errors }, echoKeys)).toBe(said)
  })
})
