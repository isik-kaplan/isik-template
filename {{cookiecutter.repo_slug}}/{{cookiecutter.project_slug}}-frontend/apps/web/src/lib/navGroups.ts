import type React from 'react'

export type NavItem = {
  href: string
  label: string
  // Items sharing a group sit together under its name, in the order the first of them comes.
  group?: string
  // A rendered element, not a component: it crosses from the server layout, where a function cannot.
  icon: React.ReactNode
}

/** The deepest entry the page sits under, so /groups/new lights Groups alone. */
export function litHref(pathname: string, hrefs: string[]): string | null {
  const owns = (href: string) => pathname === href || pathname.startsWith(`${href}/`)
  return hrefs.filter(owns).sort((one, other) => other.length - one.length)[0] ?? null
}

/** The items in runs by group, each group where its first item is: ungrouped items form a run of their own. */
export function navGroups<T extends NavItem>(items: T[]): { name: string | undefined; items: T[] }[] {
  const runs: { name: string | undefined; items: T[] }[] = []
  for (const item of items) {
    const run = runs.find((each) => each.name === item.group)
    if (run) run.items.push(item)
    else runs.push({ name: item.group, items: [item] })
  }
  return runs
}
