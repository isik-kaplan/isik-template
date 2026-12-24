import type { NameRequirement } from '@/lib/nameRequirement'
import { editableNames, handleLogsIn, offeredNames, offeredValues{% if cookiecutter.profile_photo != "excluded" %}, personLabel{% endif %} } from '@/lib/names'

let mockRequirement: NameRequirement = 'username_with_optional_full'
jest.mock('@/lib/nameRequirement', () => ({
  ...jest.requireActual('@/lib/nameRequirement'),
  nameRequirement: () => mockRequirement,
}))

const TABLE: [NameRequirement, string[], boolean][] = [
  ['username_with_optional_full', ['username', 'first_name', 'last_name'], true],
  ['full_only', ['first_name', 'last_name'], false],
  ['full_and_username', ['first_name', 'last_name', 'username'], true],
  ['full_with_optional_username', ['first_name', 'last_name', 'username'], false],
  ['username_only', ['username'], true],
]

describe('names', () => {
{% if cookiecutter.profile_photo != "excluded" %}  it.each([
    [{ first_name: 'Jane', last_name: 'Doe', username: 'jane' }, 'Jane Doe'],
    [{ first_name: 'Jane', username: 'jane' }, 'Jane'],
    [{ last_name: 'Doe', username: 'jane' }, 'Doe'],
    [{ first_name: '', last_name: '', username: 'jane' }, 'jane'],
    [{ username: null }, 'jane@example.test'],
  ])('calls somebody by their name, then their handle, then their address: %j', (names, label) => {
    expect(personLabel({ email: 'jane@example.test', ...names })).toBe(label)
  })

{% endif %}  describe.each(TABLE)('%s', (name, offered, byHandle) => {
    beforeEach(() => {
      mockRequirement = name
    })

    it('offers exactly its names, in the order a form asks', () => {
      expect(offeredNames(name)).toEqual(offered)
      expect(offeredNames()).toEqual(offered)
    })

    it('lets a handle log in only when it requires one', () => {
      expect(handleLogsIn(name)).toBe(byHandle)
      expect(handleLogsIn()).toBe(byHandle)
    })

    it('keeps only its names', () => {
      const values = { first_name: 'Jane', last_name: 'Doe', username: 'jane' }
      const kept = Object.fromEntries(offered.map((field) => [field, values[field as keyof typeof values]]))
      expect(offeredValues(values, name)).toEqual(kept)
      expect(offeredValues(values)).toEqual(kept)
    })
  })

  it('covers exactly the five a build accepts', () => {
    const { NAME_REQUIREMENTS } = jest.requireActual('@/lib/nameRequirement')
    expect(TABLE.map(([name]) => name).sort()).toEqual([...NAME_REQUIREMENTS].sort())
  })
})

describe('editableNames', () => {
  it('offers every name but a handle already chosen', () => {
    expect(editableNames({ username: '' }, 'full_and_username')).toEqual(['first_name', 'last_name', 'username'])
    expect(editableNames({ username: null }, 'username_only')).toEqual(['username'])
    expect(editableNames({ username: 'ada' }, 'full_and_username')).toEqual(['first_name', 'last_name'])
    expect(editableNames({ username: 'ada' }, 'username_only')).toEqual([])
  })
})
