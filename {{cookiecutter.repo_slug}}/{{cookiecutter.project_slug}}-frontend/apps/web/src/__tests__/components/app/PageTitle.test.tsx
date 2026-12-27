import { PageTitle } from '@/components/app/PageTitle'

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

const BACK = { href: '/people', label: 'People' }

describe('PageTitle', () => {
  it('is a serif heading alone when nothing else is given', () => {
    const { container } = render(<PageTitle>People</PageTitle>)

    expect(screen.getByRole('heading', { level: 1 }).className).toBe('font-heading text-xl')
    expect(screen.queryByRole('link')).toBeNull()
    expect(container.querySelectorAll('p')).toHaveLength(0)
    expect(container.textContent).toBe('People')
  })

  it('puts the way back above, the state beside, what it says under, and what can be done at the end', () => {
    render(
      <PageTitle
        back={BACK}
        badge={<span>Inactive</span>}
        description="alice@x.test"
        actions={<button type="button">Delete</button>}
      >
        alice
      </PageTitle>
    )

    const back = screen.getByRole('link', { name: 'People' })
    expect(back.getAttribute('href')).toBe('/people')
    expect(screen.getByText('alice@x.test').className).toBe('max-w-prose text-sm text-muted-foreground')
    const heading = screen.getByRole('heading', { level: 1, name: 'alice' })
    expect(back.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText('Inactive')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Delete' }).parentElement?.className).toBe(
      'flex flex-wrap items-start gap-2 has-[[data-unfolded]]:contents'
    )
  })
})
