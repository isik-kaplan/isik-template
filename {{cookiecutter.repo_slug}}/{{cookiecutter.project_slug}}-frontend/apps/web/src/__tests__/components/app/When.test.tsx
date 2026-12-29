import { When } from '@/components/app/When'

import { HERE } from '@/lib/when'

import { render } from '@testing-library/react'
import { expect, it } from 'vitest'

const AT = '2026-01-02T03:04:05Z'
const written = (when: React.ReactElement) => render(when).container.textContent?.replace(/\s/g, ' ')

it('writes a moment, alone or where a sentence has its place, and a sentence without one as it is', () => {
  expect(written(<When at={AT} />)).toBe('Jan 2, 2026, 3:04 AM')
  expect(written(<When at={AT} as="day" said={`Gone on ${HERE}.`} />)).toBe('Gone on January 2, 2026.')
  expect(written(<When said="Never." />)).toBe('Never.')
})
