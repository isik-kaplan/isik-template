import { i18next } from '@/i18n/client'
import type { Translate } from '@/i18n/config'
import { newPasswordSchema } from '@/lib/newPassword'

import { describe, expect, it } from 'vitest'

const t = i18next.t as unknown as Translate
const refusal = (minLength: number | null | undefined, typed: string) =>
  newPasswordSchema(t, minLength).safeParse(typed).error?.issues[0].message

describe('newPasswordSchema', () => {
  it('takes a password exactly as long as the server asks, and says the number for one shorter', () => {
    expect(refusal(9, 'a'.repeat(9))).toBeUndefined()
    expect(refusal(9, 'a'.repeat(8))).toBe('Use at least 9 characters.')
    expect(refusal(1, '')).toBe('Use at least 1 character.')
  })

  it.each([null, undefined])('refuses nothing, not even an empty one, while the length is unknown (%s)', (unknown) => {
    expect(refusal(unknown, '')).toBeUndefined()
  })
})
