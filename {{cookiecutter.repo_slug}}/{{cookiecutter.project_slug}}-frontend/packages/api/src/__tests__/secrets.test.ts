import { hiddenSecret } from '../secrets'
import { describe, expect, it } from 'vitest'

const DOTS = '\u2022'.repeat(24)

describe('hiddenSecret', () => {
  it.each([
    ['acme_pat_v1_W0kGgkMtnw9', `acme_pat_v1_${DOTS}`],
    ['2fa_ocs_v12_a_b_v1_c', `2fa_ocs_v12_${DOTS}`],
    ['whsec_ab_c', `whsec_${DOTS}`],
    // Nothing here says what it is, so nothing of it is shown.
    ['pat_abc', DOTS],
    ['s3cret', DOTS],
    ['x whsec_abc', DOTS],
    ['acme_pat_vx_abc', DOTS],
    ['', DOTS],
  ])('hides all of %s but what it is', (secret, shown) => {
    expect(hiddenSecret(secret)).toBe(shown)
  })
})
