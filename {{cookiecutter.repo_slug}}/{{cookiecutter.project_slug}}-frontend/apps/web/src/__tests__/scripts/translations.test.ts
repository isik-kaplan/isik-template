import { coverage, report } from '../../../scripts/translations.mjs'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/** A web app, and beside it a mobile one when `mobile` is given, with the catalogs named. */
function project(web: Record<string, Record<string, object>>, mobile?: Record<string, object>) {
  const root = mkdtempSync(join(tmpdir(), 'translations-'))
  for (const [language, files] of Object.entries(web))
    for (const [namespace, strings] of Object.entries(files)) {
      mkdirSync(join(root, 'web', 'src', 'locales', language), { recursive: true })
      writeFileSync(join(root, 'web', 'src', 'locales', language, `${namespace}.json`), JSON.stringify(strings))
    }
  if (mobile)
    for (const [language, strings] of Object.entries(mobile)) {
      mkdirSync(join(root, 'mobile', 'lib', 'locales'), { recursive: true })
      writeFileSync(join(root, 'mobile', 'lib', 'locales', `${language}.json`), JSON.stringify(strings))
    }
  return join(root, 'web')
}

const EN = { auth: { a: 'A', b: 'B' }, common: { c: 'C' } }

describe('translations', () => {
  it('counts a key left blank, left out, or in a file left out as untranslated, against English', () => {
    const web = project({ en: EN, tr: { auth: { a: 'Ay', b: '' } } }, { en: { x: 'X', y: 'Y' }, tr: { x: 'Iks' } })

    expect(coverage(web)).toEqual({
      tr: {
        web: { total: 3, missing: ['auth:b', 'common:c'] },
        mobile: { total: 2, missing: ['y'] },
      },
    })
  })

  it('leaves mobile out of a project without it, and says nothing of English itself', () => {
    expect(coverage(project({ en: EN }))).toEqual({})
    expect(Object.keys(coverage(project({ en: EN, tr: EN }))).sort()).toEqual(['tr'])
    expect(coverage(project({ en: EN, tr: EN })).tr.mobile).toBeUndefined()
  })

  it('says how far each language has got, and the first few keys it has not', () => {
    expect(
      report({
        tr: { web: { total: 7, missing: ['a', 'b', 'c', 'd', 'e', 'f'] }, mobile: { total: 2, missing: [] } },
        de: { web: { total: 3, missing: [] } },
        fr: { web: { total: 3, missing: ['a'] } },
      })
    ).toEqual([
      'translations: tr is 14% on web (1 of 7), 100% on mobile (2 of 2); the rest shows in English.',
      '  untranslated: a, b, c, d, e, and 1 more',
      'translations: de is complete.',
      'translations: fr is 66% on web (2 of 3); the rest shows in English.',
      '  untranslated: a',
    ])
  })

  it('warns from the command line and still passes, so a commit is never held up by it', () => {
    const script = join(import.meta.dirname, '../../../scripts/translations.mjs')

    expect(() => execFileSync('node', [script], { stdio: 'pipe' })).not.toThrow()
  })
})
