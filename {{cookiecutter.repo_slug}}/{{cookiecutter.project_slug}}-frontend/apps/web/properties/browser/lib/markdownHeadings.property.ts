import { markdownHeadings } from '@/lib/markdownHeadings'

import { test } from '@fast-check/vitest'
import fc from 'fast-check'
import { expect } from 'vitest'

// Drawn from punctuation alone, so the fallback is reached every run rather than when a draw happens to.
test.prop([fc.stringMatching(/^[!?.,;:]{1,8}$/)])(
  'anchors a heading with no letter or digit in it as a section',
  (punctuation) => {
    expect(markdownHeadings(`## ${punctuation}`)).toEqual([{ level: 2, text: punctuation, id: 'section' }])
  }
)
