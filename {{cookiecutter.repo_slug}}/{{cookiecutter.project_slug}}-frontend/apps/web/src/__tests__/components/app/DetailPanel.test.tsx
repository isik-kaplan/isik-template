import { DetailPanel, DetailRow } from '@/components/app/DetailPanel'

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

describe('DetailPanel', () => {
  it('rows each field, its label muted beside the value', () => {
    const { container } = render(
      <DetailPanel className="extra">
        <DetailRow label="Owner">bob</DetailRow>
      </DetailPanel>
    )

    expect((container.firstChild as HTMLElement).className).toBe(
      'divide-y divide-border border border-border bg-card extra'
    )
    expect(screen.getByText('Owner').className).toBe('text-sm text-muted-foreground')
    expect(screen.getByText('bob').className).toBe('text-sm')
  })
})
