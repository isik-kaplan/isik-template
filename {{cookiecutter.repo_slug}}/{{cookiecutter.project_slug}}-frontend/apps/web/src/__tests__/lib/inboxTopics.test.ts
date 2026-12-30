import { inboxTopics } from '@/lib/inboxTopics'

import { echoKeys } from '../support/translate'
import { expect, it } from 'vitest'

it('words each topic differently, security first and the rest last', () => {
  const topics = inboxTopics(echoKeys)
  expect(Object.keys(topics)[0]).toBe('security')
  expect(Object.keys(topics).at(-1)).toBe('other')
  for (const [topic, words] of Object.entries(topics)) {
    expect(words.toLowerCase()).toBe(`auth:inboxtopic${topic}`)
  }
})
