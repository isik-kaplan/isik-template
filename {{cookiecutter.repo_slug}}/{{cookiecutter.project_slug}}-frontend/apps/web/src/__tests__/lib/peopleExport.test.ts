import { type ColumnGroup, askedFor, chosenIn, fieldsOf, numberedIn } from '@/lib/peopleExport'

import { describe, expect, it } from 'vitest'

const PERSON = { label: 'Person', columns: [{ key: 'email', label: 'Email' }] } as unknown as ColumnGroup
const LABELS = {
  label: 'Labels',
  columns: [
    {
      key: 'labellings',
      label: 'Label',
      layouts: ['joined', 'numbered'],
      fields: [
        { key: 'labellings.name', label: 'name' },
        { key: 'labellings.added_by', label: 'added by' },
      ],
    },
    { key: 'notes', label: 'Note', layouts: ['joined'], fields: [{ key: 'notes.text', label: 'text' }] },
  ],
} as unknown as ColumnGroup

describe('peopleExport', () => {
  it('offers a column as itself, and each field of related data', () => {
    expect(fieldsOf(PERSON).map(({ key }) => key)).toEqual(['email'])
    expect(fieldsOf(LABELS).map(({ key }) => key)).toEqual(['labellings.name', 'labellings.added_by', 'notes.text'])
  })

  it('numbers only the related data that may be', () => {
    expect([numberedIn(PERSON), numberedIn(LABELS)]).toEqual([[], ['labellings']])
  })

  it('takes up the last export, less what is no longer offered', () => {
    const input = { columns: ['email', 'gone', 'labellings.name'], numbered: ['labellings', 'gone'], filters: 'a=b' }
    expect(chosenIn(input, [PERSON, LABELS])).toEqual({
      columns: ['email', 'labellings.name'],
      numbered: ['labellings'],
    })
  })

  it.each([null, {}, { columns: ['gone'] }])('has nothing to take up from %j', (input) => {
    expect(chosenIn(input, [PERSON])).toBeNull()
  })

  it('numbers only what something is ticked of', () => {
    expect(askedFor({ columns: ['email', 'labellings.name'], numbered: ['memberships', 'labellings'] })).toEqual({
      columns: ['email', 'labellings.name'],
      numbered: ['labellings'],
    })
    // Its name alone, or one that merely begins like it, is not one of its fields.
    expect(askedFor({ columns: ['labellings', 'labellings2.name'], numbered: ['labellings'] }).numbered).toEqual([])
  })
})
