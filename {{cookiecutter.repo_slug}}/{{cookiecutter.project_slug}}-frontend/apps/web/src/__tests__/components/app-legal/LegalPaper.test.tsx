import { LegalPaper } from '@/components/app-legal/LegalPaper'

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

describe('LegalPaper', () => {
  it('puts the bar first, then the title, what is said under it, and the page', () => {
    const { container } = render(
      <LegalPaper bar={<nav>bar</nav>} title="Privacy Policy" subtitle="In force since today.">
        <p>text</p>
      </LegalPaper>
    )

    expect(container.textContent).toBe('barPrivacy PolicyIn force since today.text')
    expect(screen.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeTruthy()
  })

  it('leaves out what it is not given', () => {
    const { container } = render(
      <LegalPaper title="Cookies and Storage">
        <p>text</p>
      </LegalPaper>
    )

    expect(container.querySelectorAll('p')).toHaveLength(1)
    expect(container.textContent).toBe('Cookies and Storagetext')
  })
})
