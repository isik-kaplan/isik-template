import { type Field, fieldsFor } from '@/components/app-admin/pages/fields'

import { HERE } from '@/lib/when'

import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

type Row = { id: string; name: string; made: string | null }
const ROW: Row = { id: 'r1', name: 'First', made: '2026-01-02T03:04:05Z' }

const opened = fieldsFor<Row>(({ id }) => `/rows/${id}`)
const closed = fieldsFor<Row>()

function drawn({ className, cell }: Field<Row>, row = ROW) {
  const { container, unmount } = render(<div className={className}>{cell(row)}</div>)
  const html = container.innerHTML
  unmount()
  return html
}

describe('the kinds of field', () => {
  it('lead to the row from what it goes by, or say it plainly where there is no page', () => {
    expect(drawn(opened.own('name', 'Name'))).toMatchInlineSnapshot(
      `"<div><a class="font-medium hover:underline" href="/rows/r1">First</a></div>"`
    )
    expect(drawn(opened.own('name', 'Name', { strong: false }))).toMatchInlineSnapshot(
      `"<div><a class="hover:underline" href="/rows/r1">First</a></div>"`
    )
    expect(drawn(closed.own('name', 'Name'))).toMatchInlineSnapshot(
      `"<div><span class="font-medium">First</span></div>"`
    )
  })

  it('wrap what a row goes by when told to, or when something is said under it', () => {
    const under = ({ id }: Row) => <span>{id}</span>
    expect(opened.own('name', 'Name').className).toBeUndefined()
    expect(opened.own('name', 'Name', { wrap: true }).className).toBe('whitespace-normal')
    expect(opened.own('name', 'Name', { under }).className).toBe('whitespace-normal')
    expect(opened.own('name', 'Name', { under, wrap: false }).className).toBeUndefined()
    expect(drawn(opened.own('name', 'Name', { under }))).toMatchInlineSnapshot(
      `"<div class="whitespace-normal"><div class="flex flex-col gap-0.5"><a class="font-medium hover:underline" href="/rows/r1">First</a><span>r1</span></div></div>"`
    )
  })

  it('say a note quietly, wrapped only when told to', () => {
    expect(opened.note('name', 'Name').className).toBe('text-muted-foreground')
    expect(opened.note('name', 'Name', { wrap: true }).className).toBe('whitespace-normal text-muted-foreground')
  })

  it('say when, to the day, the minute or the second, or that there is no such moment', () => {
    expect(drawn(opened.day('made', 'Made'))).toContain('Jan 2, 2026')
    expect(drawn(opened.moment('made', 'Made'))).toMatch(/Jan 2, 2026, 3:04\sAM/)
    expect(drawn(opened.exact('made', 'Made'))).toMatch(/Jan 2, 2026, 3:04:05\sAM/)
    expect(drawn(opened.day('made', 'Made', 'Never'), { ...ROW, made: null })).toContain('Never')
    const { container } = render(
      <>
        {opened.on(ROW.made!, `Made ${HERE}.`)} {opened.at(ROW.made!)}
      </>
    )
    expect(container.textContent).toMatch(/^Made Jan 2, 2026\. Jan 2, 2026, 3:04\sAM$/)
  })

  it('name the field they read, which is what a list sorts by', () => {
    expect(opened.text('name', 'Name').name).toBe('name')
    expect(opened.text(({ name }) => name, 'Name').name).toBeUndefined()
  })
})
