import { TablePanel } from '@/components/app/TablePanel'

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

describe('TablePanel', () => {
  it('is a region named by its title, with what can be done beside it and the table under', () => {
    render(
      <TablePanel title="Terms of Service" actions={<button type="button">New draft</button>}>
        <p>rows</p>
      </TablePanel>
    )

    const region = screen.getByRole('region', { name: 'Terms of Service' })
    expect(region.className).toBe('overflow-hidden border border-border bg-card')
    expect(screen.getByRole('heading', { level: 2 }).className).toBe('grow font-heading text-sm font-semibold')
    expect(region.textContent).toBe('Terms of ServiceNew draftrows')
  })

  it('names each panel apart from its neighbours', () => {
    render(
      <>
        <TablePanel title="One">a</TablePanel>
        <TablePanel title="Two">b</TablePanel>
      </>
    )

    expect(screen.getByRole('region', { name: 'One' }).textContent).toBe('Onea')
    expect(screen.getByRole('region', { name: 'Two' }).textContent).toBe('Twob')
  })
})
