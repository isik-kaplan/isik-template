import { StorageTickBox } from '@/components/app-legal/StorageTickBox'

import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const ON = { on: true }
const OFF = { on: false }
const NEEDED = { on: true, fixed: 'needed' as const }
const UNUSED = { on: false, fixed: 'notUsed' as const }

describe('StorageTickBox', () => {
  it.each([
    ['all of them', [ON, ON], [true, false, false], false],
    ['none', [OFF, OFF], [false, false, false], true],
    ['some', [ON, OFF], [false, true, false], true],
    ['all there is to choose', [ON, UNUSED], [true, false, false], false],
    ['nothing there is to choose', [NEEDED, OFF], [false, false, false], true],
    ['what is needed', [NEEDED], [true, false, true], null],
    ['what is not in use', [UNUSED], [false, false, true], null],
  ])('shows %s, and what a press asks for', (_, ticks, [checked, dash, disabled], asks) => {
    const onTick = vi.fn()
    render(<StorageTickBox label="Allow it" ticks={ticks} answers onTick={onTick} />)

    const box = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Allow it' })
    expect([box.checked, box.indeterminate, box.disabled]).toEqual([checked, dash, disabled])
    if (asks === null) return
    fireEvent.click(box)
    expect(onTick).toHaveBeenCalledExactlyOnceWith(asks)
  })

  it('waits for the page to answer', () => {
    render(<StorageTickBox label="Allow it" ticks={[ON]} answers={false} onTick={vi.fn()} />)

    expect(screen.getByRole<HTMLInputElement>('checkbox').disabled).toBe(true)
  })
})
