import { AdminPage } from '@/components/app-admin/AdminPage'

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

const BACK = { href: '/people', label: 'People' }

describe('AdminPage', () => {
  it('titles the page and holds what it is given under the title', () => {
    const { container } = render(
      <AdminPage
        title="alice"
        description="alice@x.test"
        back={BACK}
        badge={<span>Inactive</span>}
        actions={<button type="button">Delete</button>}
      >
        <p>fields</p>
      </AdminPage>
    )

    expect((container.firstChild as HTMLElement).className).toBe('flex flex-col gap-6')
    const heading = screen.getByRole('heading', { level: 1, name: 'alice' })
    expect(screen.getByRole('link', { name: 'People' })).toBeTruthy()
    expect(screen.getByText('alice@x.test')).toBeTruthy()
    expect(screen.getByText('Inactive')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeTruthy()
    expect(heading.compareDocumentPosition(screen.getByText('fields')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
