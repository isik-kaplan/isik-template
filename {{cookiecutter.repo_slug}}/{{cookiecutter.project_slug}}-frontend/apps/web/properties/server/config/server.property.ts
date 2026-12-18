import { TLS_TERMINATIONS, tlsTermination } from '@/config/server'

import { test } from '@fast-check/vitest'
import fc from 'fast-check'
import { describe, expect } from 'vitest'

describe('the server config', () => {
  test.prop([fc.oneof(fc.constantFrom<string>(...TLS_TERMINATIONS), fc.string())])(
    'takes who terminates TLS when it is one of the two, and refuses anything else by name',
    (value) => {
      const read = tlsTermination()
      if ((TLS_TERMINATIONS as readonly string[]).includes(value)) expect(read(value)).toBe(value)
      else expect(() => read(value)).toThrow(`TLS__TERMINATION is ${JSON.stringify(value)}`)
    }
  )
})
