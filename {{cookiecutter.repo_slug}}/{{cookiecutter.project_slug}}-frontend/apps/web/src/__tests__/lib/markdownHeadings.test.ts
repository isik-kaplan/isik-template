import { markdownHeadings } from '@/lib/markdownHeadings'

import { describe, expect, it } from 'vitest'

describe('markdownHeadings', () => {
  it('reads the second- and third-level headings in order, as plain text with an anchor each', () => {
    expect(
      markdownHeadings('# Title\n\n## 1\\. Your *account*\n\ntext\n\n### What [happens](/x) to `data`\n\n#### Deep')
    ).toEqual([
      { level: 2, text: '1. Your account', id: '1-your-account' },
      { level: 3, text: 'What happens to data', id: 'what-happens-to-data' },
    ])
  })

  it('numbers a repeated anchor, drops accents, and names a heading of symbols alone', () => {
    expect(markdownHeadings('## Hesabınız\n## Çıkış\n## Notes\n## Notes ##\n## ---').map(({ id }) => id)).toEqual([
      'hesabiniz',
      'cikis',
      'notes',
      'notes-2',
      'section',
    ])
  })

  it('skips what looks like a heading inside a code block, fenced either way', () => {
    expect(markdownHeadings('```\n## not\n```\n~~~\n## nor\n~~~\n## yes').map(({ text }) => text)).toEqual(['yes'])
  })

  it('opens a code block only with a fence at the start of a line, and reads past extra spaces after the hashes', () => {
    expect(markdownHeadings('Fence with ``` or ~~~.\n##   Spaced').map(({ text }) => text)).toEqual(['Spaced'])
  })
})
