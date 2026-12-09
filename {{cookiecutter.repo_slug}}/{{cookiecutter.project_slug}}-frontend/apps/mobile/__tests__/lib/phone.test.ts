import { phoneOf } from '@/lib/phone'

describe('phoneOf', () => {
  it('sends a number that was given', () => {
    expect(phoneOf('+14155550123')).toEqual({ phone: '+14155550123' })
  })

  it('sends no number when an optional one was left empty', () => {
    expect(phoneOf('')).toEqual({})
  })
})

describe('PHONE', () => {
{%- if cookiecutter.phone == "excluded" %}
  it('is none, in a project generated without numbers', () => {
    expect(jest.requireActual('@/lib/phoneOption').PHONE).toBe('none')
  })
{%- else %}
  const read = (enabled: string | undefined) => {
    let phone: unknown
    jest.isolateModules(() => {
      const before = process.env.EXPO_PUBLIC_PHONE_ENABLED
      if (enabled === undefined) delete process.env.EXPO_PUBLIC_PHONE_ENABLED
      else process.env.EXPO_PUBLIC_PHONE_ENABLED = enabled
      phone = jest.requireActual('@/lib/phoneOption').PHONE
      if (before === undefined) delete process.env.EXPO_PUBLIC_PHONE_ENABLED
      else process.env.EXPO_PUBLIC_PHONE_ENABLED = before
    })
    return phone
  }

  it.each([
    ['true', '{{ cookiecutter.phone }}'],
    ['false', 'none'],
    [undefined, '{{ cookiecutter.phone if cookiecutter.phone_enabled == "on" else "none" }}'],
  ])(
    'is the option chosen at generation while EXPO_PUBLIC_PHONE_ENABLED=%s is on, none while off',
    (enabled, phone) => {
      expect(read(enabled)).toBe(phone)
    }
  )
{%- endif %}
})
