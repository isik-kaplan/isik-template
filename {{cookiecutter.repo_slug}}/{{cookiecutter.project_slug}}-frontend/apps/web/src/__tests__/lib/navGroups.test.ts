import { litHref, navGroups } from '@/lib/navGroups'

import { describe, expect, it } from 'vitest'

describe('litHref', () => {
  it('names the deepest entry a page sits under, and none off every entry', () => {
    expect(litHref('/groups/new', ['/groups', '/groups/new', '/people'])).toBe('/groups/new')
    expect(litHref('/groups/7', ['/groups', '/people'])).toBe('/groups')
    expect(litHref('/groupsx', ['/groups'])).toBeNull()
  })
})

describe('navGroups', () => {
  it('runs the items by group in the order each group first comes, ungrouped ones as a run of their own', () => {
    const item = (href: string, group?: string) => ({ href, label: href, icon: null, group })

    expect(
      navGroups([item('a', 'One'), item('b', 'Two'), item('c', 'One'), item('d')]).map(({ name, items }) => [
        name,
        items.map(({ href }) => href),
      ])
    ).toEqual([
      ['One', ['a', 'c']],
      ['Two', ['b']],
      [undefined, ['d']],
    ])
  })
})
