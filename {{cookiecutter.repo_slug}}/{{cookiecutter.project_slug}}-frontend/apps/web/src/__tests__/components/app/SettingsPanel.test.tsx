import { SettingsPanel, SettingsPanelBody, SettingsRow, SettingsRows } from '@/components/app/SettingsPanel'

import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

describe('SettingsPanel', () => {
  it('is a region named by its title, described under it, with its actions beside and its footer below', () => {
    render(
      <SettingsPanel
        title="Email addresses"
        description="Where mail goes."
        actions={<button type="button">Add</button>}
        footer={<button type="button">Save</button>}
      >
        <SettingsPanelBody>body</SettingsPanelBody>
      </SettingsPanel>
    )

    const panel = screen.getByRole('region', { name: 'Email addresses' })
    expect(panel.className).toContain('border-border')
    expect(panel.className).toContain('bg-card')
    expect(within(panel).getByRole('heading', { level: 2 }).className).toBe('font-heading text-sm font-semibold')
    expect(within(panel).getByText('Where mail goes.').className).toContain('text-muted-foreground')
    const [header, body, footer] = Array.from(panel.children)
    expect(within(header as HTMLElement).getByRole('button', { name: 'Add' }).parentElement!.className).toContain(
      'shrink-0'
    )
    expect(body.textContent).toBe('body')
    expect(body.className).toContain('p-5')
    expect(footer.className).toContain('border-t')
    expect(within(footer as HTMLElement).getByRole('button', { name: 'Save' })).toBeTruthy()
  })

  it('has no description, actions or footer it was not given', () => {
    render(<SettingsPanel title="Plain" />)

    const panel = screen.getByRole('region', { name: 'Plain' })
    expect(panel.children).toHaveLength(1)
    expect(panel.firstElementChild!.children).toHaveLength(1)
    expect(panel.querySelectorAll('p')).toHaveLength(0)
  })

  it('reads as a danger zone in its danger tone, and takes an extra class', () => {
    render(<SettingsPanel title="Delete account" tone="danger" className="extra" />)

    const panel = screen.getByRole('region', { name: 'Delete account' })
    expect(panel.className).toContain('border-destructive/50')
    expect(panel.className).toContain('extra')
    expect(screen.getByRole('heading', { name: 'Delete account' }).className).toContain('text-destructive')
  })
})

describe('SettingsRow', () => {
  it('lays out its name, badges and muted line on the left, and its control on the right', () => {
    render(
      <SettingsRows>
        <SettingsRow label="ada@example.test" badges={<span>Primary</span>} description="Added in May">
          <button type="button">Remove</button>
        </SettingsRow>
      </SettingsRows>
    )

    const row = screen.getByRole('listitem')
    expect(row.parentElement?.className).toContain('divide-y')
    expect(row.className).toContain('px-5')
    const [left, right] = Array.from(row.children)
    expect(left.textContent).toBe('ada@example.testPrimaryAdded in May')
    expect(within(right as HTMLElement).getByRole('button', { name: 'Remove' })).toBeTruthy()
  })

  it('has no right side without a control, no muted line without one, and can be a plain block', () => {
    const { container } = render(<SettingsRow as="div" label="Name" />)

    const row = container.firstElementChild as HTMLElement
    expect(row.tagName).toBe('DIV')
    expect(row.children).toHaveLength(1)
    expect(row.querySelectorAll('.text-muted-foreground')).toHaveLength(0)
  })
})
