import { TextField } from '@/components/app/fields'

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

describe('TextField', () => {
  it('stacks its label over it, wearing what its form adds', () => {
    render(<TextField label="Name" fieldClassName="flex-1" value="" onValue={() => undefined} />)

    expect(screen.getByText('Name').parentElement!.className).toBe('flex flex-col gap-2 flex-1')
  })
})
