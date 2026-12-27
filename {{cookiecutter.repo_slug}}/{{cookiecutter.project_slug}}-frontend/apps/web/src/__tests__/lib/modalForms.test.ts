import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = join(process.cwd(), 'src')
const FIELD = /<(Input|Textarea|textarea|input|select|Select|Checkbox|Switch|RemoteCombobox|RemoteMultiPicker)\b/

// These search for something to pick.
{%- if cookiecutter.__attachments != "excluded" %}
const PICKERS = [
  'components/app-search/CommandPalette.tsx',
  'components/app/LibraryPicker.tsx',
  'components/app/VariableChip.tsx',
]
{%- else %}
const PICKERS = ['components/app-search/CommandPalette.tsx']
{%- endif %}

describe('the windows', () => {
  it('only confirm or pick: a form unfolds in place (Unfold) or has a page', () => {
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter(
      (file) => file.endsWith('.tsx') && !file.startsWith('__tests__')
    )
    const withFields = files.filter((file) => {
      const text = readFileSync(join(SRC, file), 'utf8')
      return [...text.matchAll(/<(Alert)?DialogContent\b[\s\S]*?<\/(Alert)?DialogContent>/g)].some(([window]) =>
        FIELD.test(window)
      )
    })

    expect(files.length).toBeGreaterThan(100)
    expect(withFields.sort()).toEqual(PICKERS)
  })
})
