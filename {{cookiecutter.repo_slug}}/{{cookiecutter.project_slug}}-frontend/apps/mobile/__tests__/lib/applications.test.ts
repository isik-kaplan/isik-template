import {
  type Application,
  approvalLabel,
  formOf,
  grantLabel,
  missingFrom,
  redirectUrisFrom,
  refusalMessage,
} from '@/lib/applications'
import i18n from '@/lib/i18n'

const DEVICE = 'urn:ietf:params:oauth:grant-type:device_code'
const FORM = { name: 'Reader', description: '', redirectUris: 'https://a.test/back', scopes: [] }

describe('applications', () => {
  it('says how one signs people in, and where it stands', () => {
    expect(grantLabel('authorization-code', i18n.t)).toBe('Signs people in through their browser')
    expect(grantLabel(DEVICE, i18n.t)).toBe('Shows a code to enter here, like a command line')
    expect(approvalLabel('pending', i18n.t)).toBe('Waiting for approval')
    expect(approvalLabel('approved', i18n.t)).toBe('Approved')
    expect(approvalLabel('withdrawn', i18n.t)).toBe('Withdrawn')
    expect(approvalLabel('disabled', i18n.t)).toBe('Switched off')
  })

  it('reads an application into a form, what was left out as empty', () => {
    const application = { name: 'Reader' } as Application
    expect(formOf(application)).toEqual({ name: 'Reader', description: '', redirectUris: '', scopes: [] })
    expect(
      formOf({ ...application, description: 'Reads', redirect_uris: ['a:/', 'b:/'], requested_scopes: ['users:read'] })
    ).toEqual({ name: 'Reader', description: 'Reads', redirectUris: 'a:/\nb:/', scopes: ['users:read'] })
  })

  it('takes a redirect URI a line, without blanks', () => {
    expect(redirectUrisFrom(' https://a.test \n\n  \nhttps://b.test')).toEqual(['https://a.test', 'https://b.test'])
  })

  it('wants a name, and somewhere to return to unless it is a device', () => {
    expect(missingFrom(FORM, 'authorization-code', i18n.t)).toBeUndefined()
    expect(missingFrom({ ...FORM, name: '  ' }, 'authorization-code', i18n.t)).toBe('Give the app a name.')
    const nowhere = { ...FORM, redirectUris: ' \n ' }
    expect(missingFrom(nowhere, 'authorization-code', i18n.t)).toBe('Add at least one redirect URI.')
    expect(missingFrom(nowhere, DEVICE, i18n.t)).toBeUndefined()
  })

  it('says what the backend refused, a field first, else the fallback', () => {
    expect(refusalMessage({ redirect_uris: ['Not a URI.'] }, 'No.')).toBe('Not a URI.')
    expect(refusalMessage({ detail: 'Switch it off first.' }, 'No.')).toBe('Switch it off first.')
    expect(refusalMessage(undefined, 'No.')).toBe('No.')
  })
})
