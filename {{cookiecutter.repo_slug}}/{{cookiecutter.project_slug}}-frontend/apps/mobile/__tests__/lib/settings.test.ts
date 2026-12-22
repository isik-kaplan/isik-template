import i18n from '@/lib/i18n'
import { baseType, lastEnd, nullLabelOf, optionsOf, parsed, whyOf } from '@/lib/settings'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

const setting = (more: Record<string, unknown>) =>
  ({
    name: 's',
    type: 'int',
    value: 1,
    origin: 'own',
    forced_reason: '',
    may_change: true,
    ...more,
  }) as ApiType<'Setting'>

describe('settings', () => {
  it('says why a setting is what it is, unless it is the person’s own doing', () => {
    expect(whyOf(setting({ origin: 'forced', forced_reason: 'Policy' }), i18n.t)).toBe('Set by staff: Policy')
    expect(whyOf(setting({ origin: 'forced' }), i18n.t)).toBe('Set by staff.')
    expect(whyOf(setting({ origin: 'feature_missing' }), i18n.t)).toBe("Needs a feature you don't have.")
    expect(whyOf(setting({ origin: 'limited' }), i18n.t)).toBe(
      'Kept lower than you chose until you have the feature that allows more.'
    )
    expect(whyOf(setting({ origin: 'own' }), i18n.t)).toBeNull()
  })

  it('ends a feature with its last grant, and never while any grant is for good', () => {
    const feature = (ends: (string | null)[]) =>
      ({ name: 'f', grants: ends.map((expires_at) => ({ expires_at })) }) as unknown as ApiType<'Feature'>

    expect(lastEnd(feature(['2027-01-01T00:00:00.000Z', '2027-03-01T00:00:00.000Z']))).toBe('2027-03-01T00:00:00.000Z')
    expect(lastEnd(feature(['2027-01-01T00:00:00.000Z', null]))).toBeNull()
    expect(lastEnd(feature([]))).toBeNull()
  })

  it('reads the type a value has, whether or not it may be None', () => {
    expect(baseType(setting({ type: 'int_or_null' }))).toBe('int')
    expect(baseType(setting({ type: 'str' }))).toBe('str')
  })

  it('names None only on a setting that may be None', () => {
    expect(nullLabelOf(setting({ null_label: 'No limit' }))).toBe('No limit')
    expect(nullLabelOf(setting({}))).toBeNull()
  })

  it('reads a number from a numeric draft, leaving blank and text as typed', () => {
    expect(parsed(setting({ type: 'int' }), '42')).toBe(42)
    expect(parsed(setting({ type: 'float_or_null' }), '1.5')).toBe(1.5)
    expect(parsed(setting({ type: 'int' }), '  ')).toBe('  ')
    expect(parsed(setting({ type: 'str' }), '42')).toBe('42')
  })

  it("offers a choice's own choices, yes, no and None for a bool that may be None, and nothing else", () => {
    const choices = [{ value: 'a', label: 'A' }]
    expect(optionsOf(setting({ type: 'str', choices }), i18n.t)).toBe(choices)
    expect(optionsOf(setting({ type: 'bool_or_null', null_label: 'Default' }), i18n.t)).toEqual([
      { value: true, label: 'On' },
      { value: false, label: 'Off' },
      { value: null, label: 'Default' },
    ])
    expect(optionsOf(setting({ type: 'bool' }), i18n.t)).toBeNull()
    expect(optionsOf(setting({ type: 'int_or_null', null_label: 'No limit' }), i18n.t)).toBeNull()
  })
})
