#!/usr/bin/env node
/**
 * Which source files each mutation shard mutates, by folder: a new file is in one already. Every shard runs the whole
 * suite, since a mutant dies to any test.
 *
 *     npx stryker run --mutate "$(node scripts/mutation-shards.mjs lib)"
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(import.meta.dirname, '..')

// `--mutate` replaces the config's list rather than narrowing it, so its exclusions are carried over.
const EXCLUDED = JSON.parse(readFileSync(join(ROOT, 'stryker.config.json'), 'utf8')).mutate.filter((pattern) =>
  pattern.startsWith('!')
)

const PROFILE = 'app/(authenticated)/profile/'

function sources(folder) {
  return readdirSync(join(ROOT, folder), { withFileTypes: true }).flatMap((entry) => {
    const file = `${folder}/${entry.name}`
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sources(file)
    return /(?<!\.d)\.tsx?$/.test(entry.name) ? [file] : []
  })
}

const screens = sources('app')

export const SHARDS = {
  profile: screens.filter((file) => file.startsWith(PROFILE)),
  // Signing in and up, and everything else that is a screen.
  screens: screens.filter((file) => !file.startsWith(PROFILE)),
  // What the screens share, and the theme they are drawn in.
  components: [...sources('components'), ...sources('theme')],
  lib: sources('lib'),
}

// `(authenticated)` and `[id]` mean something else in a glob; `?` stands for any one character.
export const mutateFor = (shard) =>
  [...SHARDS[shard].map((file) => file.replace(/[()[\]]/g, '?')), ...EXCLUDED].join(',')

// Only when run as a command: the shard test imports SHARDS.
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const shard = process.argv[2] ?? ''
  if (shard === '--json') {
    // CI builds its matrix from this, so a new shard needs no CI change.
    console.log(JSON.stringify(Object.keys(SHARDS)))
  } else if (Object.hasOwn(SHARDS, shard)) {
    console.log(mutateFor(shard))
  } else {
    console.error(`unknown shard ${JSON.stringify(shard)}. one of: ${Object.keys(SHARDS).join(', ')}`)
    process.exit(2)
  }
}
