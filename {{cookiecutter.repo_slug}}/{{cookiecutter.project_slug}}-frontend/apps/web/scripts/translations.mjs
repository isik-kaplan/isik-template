/**
 * How much of each language is translated, on the web and on mobile, against English. A warning and never a
 * failure: what is left shows in English, and a half-done language is no reason to stop a commit.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))

/** Each key of `english` this language leaves out or leaves blank, as `prefix` + key. */
function untranslated(english, translated, prefix) {
  return Object.keys(english)
    .filter((key) => !translated[key])
    .map((key) => `${prefix}${key}`)
}

/** Per language other than English: how many strings there are, and which of them are not translated. */
export function coverage(web) {
  /** @type {Record<string, Record<string, { total: number, missing: string[] }>>} */
  const languages = {}
  const add = (language, surface, total, missing) => {
    languages[language] ??= {}
    languages[language][surface] = { total, missing }
  }

  const locales = join(web, 'src', 'locales')
  for (const language of readdirSync(locales).filter((name) => name !== 'en')) {
    const missing = []
    let total = 0
    for (const file of readdirSync(join(locales, 'en'))) {
      const english = read(join(locales, 'en', file))
      const namespace = file.replace(/\.json$/, '')
      const path = join(locales, language, file)
      total += Object.keys(english).length
      missing.push(...untranslated(english, existsSync(path) ? read(path) : {}, `${namespace}:`))
    }
    add(language, 'web', total, missing)
  }

  // Mobile is left out of a bake that chose not to have it.
  const mobile = join(web, '..', 'mobile', 'lib', 'locales')
  if (existsSync(mobile)) {
    const english = read(join(mobile, 'en.json'))
    for (const file of readdirSync(mobile).filter((name) => name !== 'en.json')) {
      add(
        file.replace(/\.json$/, ''),
        'mobile',
        Object.keys(english).length,
        untranslated(english, read(join(mobile, file)), '')
      )
    }
  }
  return languages
}

/** What to say, a line per language and the first few untranslated keys of each. */
export function report(languages) {
  return Object.entries(languages).flatMap(([language, surfaces]) => {
    const parts = Object.entries(surfaces).map(([surface, { total, missing }]) => {
      const done = total - missing.length
      return `${Math.floor((done * 100) / total)}% on ${surface} (${done} of ${total})`
    })
    const missing = Object.values(surfaces).flatMap((surface) => surface.missing)
    if (missing.length === 0) return [`translations: ${language} is complete.`]
    const named = missing.slice(0, 5).join(', ')
    const rest = missing.length > 5 ? `, and ${missing.length - 5} more` : ''
    return [
      `translations: ${language} is ${parts.join(', ')}; the rest shows in English.`,
      `  untranslated: ${named}${rest}`,
    ]
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const line of report(coverage(join(import.meta.dirname, '..')))) console.warn(line)
}
