import { EmptyState } from '@/components/app/EmptyState'

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

describe('EmptyState', () => {
  it('says what it is given under a finished tree, hidden from a screen reader as the picture it is', () => {
    const { container } = render(<EmptyState className="extra">No groups.</EmptyState>)

    expect((container.firstChild as HTMLElement).className).toBe('flex flex-col items-center gap-3 px-4 py-10 extra')
    const tree = container.querySelector('.tree') as HTMLElement
    expect(tree.className).toContain('tree--drawn')
    expect(tree.className).toContain('h-40 w-40')
    expect(tree.getAttribute('aria-hidden')).toBe('true')
    expect(screen.getByText('No groups.').className).toBe('max-w-prose text-center text-sm text-muted-foreground')
  })
})
