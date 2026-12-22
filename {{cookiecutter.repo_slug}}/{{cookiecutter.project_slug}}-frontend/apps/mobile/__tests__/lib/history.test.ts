import { changedFields, historyActionLabels, historyFieldLabels } from '@/lib/history'
import i18n from '@/lib/i18n'

describe('history labels', () => {
  const fields = historyFieldLabels(i18n.t)

  it('labels every field a person would recognise', () => {
    expect(fields).toEqual({
      username: 'Username',
      email: 'Email',
      first_name: 'First name',
      last_name: 'Last name',
      language: 'Language',
      password: 'Password',
      last_login: 'Last login',
      is_active: 'Active',
      is_staff: 'Staff',
      is_superuser: 'Superuser',
    })
  })

  it('labels every action', () => {
    expect(historyActionLabels(i18n.t)).toEqual({
      insert: 'Account created',
      update: 'Account updated',
      delete: 'Account deleted',
    })
  })

  it('lists changed fields by label, keeps an unlabelled one by name, and leaves out bookkeeping', () => {
    expect(changedFields({ email: 1, updated_at: 2, toString: 3 }, fields)).toEqual(['Email', 'toString'])
  })

  it('lists nothing for no changes', () => {
    expect(changedFields(null, fields)).toEqual([])
  })
})
