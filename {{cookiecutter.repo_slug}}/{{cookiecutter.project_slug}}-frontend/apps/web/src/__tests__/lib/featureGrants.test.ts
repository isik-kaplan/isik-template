import type { Translate } from '@/i18n/config'
import { grantSourceLabel, grantStatusLabel, settingOriginLabel, settingValueText } from '@/lib/featureGrants'

import { describe, expect, it } from 'vitest'

const t = ((key: string) => key) as unknown as Translate

describe('featureGrants', () => {
  it('words a grant by its status', () => {
    expect(grantStatusLabel('active', t)).toBe('auth:featureGrantStatusActive')
    expect(grantStatusLabel('revoked', t)).toBe('auth:featureGrantStatusRevoked')
  })

  it.each([
    ['staff', 'auth:grantSourceStaff'],
    ['trial', 'auth:grantSourceTrial'],
{%- if cookiecutter.billing != "excluded" %}
    ['revenuecat', 'auth:grantSourceStore'],
{%- endif %}
    ['invoice', 'invoice'],
  ])('words a grant from %s', (source, expected) => {
    expect(grantSourceLabel(source, t)).toBe(expected)
  })

  it.each([
    ['forced', 'auth:settingOriginForced'],
    ['own', 'auth:settingOriginOwn'],
    ['limited', 'auth:settingOriginLimited'],
    ['feature_missing', 'auth:settingOriginFeatureMissing'],
    ['default', 'auth:settingOriginDefault'],
  ])('words why a setting is %s', (origin, expected) => {
    expect(settingOriginLabel(origin, t)).toBe(expected)
  })

  it.each([
    [null, '-'],
    [undefined, '-'],
    ['plain', 'plain'],
    [30, '30'],
    [true, 'true'],
  ])('shows %j as staff read it', (value, expected) => {
    expect(settingValueText(value)).toBe(expected)
  })
})
