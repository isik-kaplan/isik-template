import { richTextExtensions } from '@/lib/richTextExtensions'

import { getSchema } from '@tiptap/core'
import { describe, expect, it } from 'vitest'

describe('richTextExtensions', () => {
  it("keeps the image's own attributes, adding the attachment it shows", () => {
    const attrs = getSchema(richTextExtensions).nodes.image.spec.attrs ?? {}

    expect(Object.keys(attrs)).toEqual(expect.arrayContaining(['src', 'alt', 'title', 'attachment']))
    expect(attrs.attachment).toEqual({ default: null })
  })
})
