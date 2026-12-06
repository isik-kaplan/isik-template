import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

function sources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sources(path)
    return entry.name.endsWith('.tsx') ? [path] : []
  })
}

// Up to the first `>` outside braces, since a handler written inline holds one of its own.
function openingTags(source: string): string[] {
  const tags = []
  for (const match of source.matchAll(/<form\b/g)) {
    let depth = 0
    let end = match.index
    while (end < source.length && !(source[end] === '>' && depth === 0)) {
      if (source[end] === '{') depth += 1
      if (source[end] === '}') depth -= 1
      end += 1
    }
    tags.push(source.slice(match.index, end + 1))
  }
  return tags
}

describe('every form', () => {
  it('names its method, so one sent before hydration carries its fields in a body, not a logged URL', () => {
    const forms = sources('src').flatMap((path) => {
      const code = readFileSync(path, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '')
      return openingTags(code).map((tag) => ({ path, tag }))
    })

    // A floor that still holds in the smallest bake, so a glob that stopped finding forms fails.
    expect(forms.length).toBeGreaterThan(15)
    expect(forms.filter(({ tag }) => !/\bmethod=/.test(tag)).map(({ path }) => path)).toEqual([])
  })
})
