import { Markdown } from '@/components/app/Markdown'

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

describe('Markdown', () => {
  it('renders markdown source as real HTML', () => {
    render(<Markdown>{'# Title\n\nSome *body* text.'}</Markdown>)

    expect(screen.getByRole('heading', { name: 'Title' })).toBeTruthy()
    expect(screen.getByText('body').tagName).toBe('EM')
  })

  it('renders GitHub-flavored tables via remark-gfm', () => {
    render(<Markdown>{'| a | b |\n| - | - |\n| 1 | 2 |'}</Markdown>)

    expect(screen.getByRole('table')).toBeTruthy()
  })

  it('merges an extra className onto the block, alongside the built-in prose styling', () => {
    const { container } = render(<Markdown className="custom-class">Body</Markdown>)

    const block = container.querySelector('.custom-class')
    expect(block).toBeTruthy()
    expect(block?.className).toContain('prose')
  })

  it('anchors the second- and third-level headings as markdownHeadings names them, and no others', () => {
    render(<Markdown>{'# Top\n\n## 1\\. Your *account*\n\n### Details\n\n## Details\n\n#### Deep'}</Markdown>)

    expect(screen.getByRole('heading', { level: 1 }).id).toBe('')
    expect(screen.getByRole('heading', { name: '1. Your account' }).id).toBe('1-your-account')
    expect(screen.getAllByRole('heading', { name: 'Details' }).map((heading) => heading.id)).toEqual([
      'details',
      'details-2',
    ])
    expect(screen.getByRole('heading', { name: 'Details', level: 3 }).className).toContain('scroll-mt-6')
    expect(screen.getByRole('heading', { level: 4 }).id).toBe('')
  })
})
