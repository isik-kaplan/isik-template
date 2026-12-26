#!/usr/bin/env node
// Fails unless src/sync.json holds each table the API document (argv[2]) lets a device keep, as it says it. With
// --write, brings it in line. DeviceTables in src/offline.ts names the same tables for the types.
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), 'src')
const document = JSON.parse(readFileSync(process.argv[2], 'utf8'))

const schemas = Object.fromEntries(
  Object.entries(document.components.schemas)
    .filter(([, schema]) => schema['x-sync'])
    .map(([name, schema]) => [name, { 'x-sync': schema['x-sync'] }])
)
const expected = JSON.stringify({ components: { schemas } }, null, 2)
if (process.argv.includes('--write')) writeFileSync(path.join(src, 'sync.json'), `${expected}\n`)

const problems = []
if (Object.keys(schemas).length === 0) problems.push('the document syncs no table, so nothing was checked.')
const kept = JSON.parse(readFileSync(path.join(src, 'sync.json'), 'utf8'))
if (JSON.stringify(kept, null, 2) !== expected)
  problems.push('src/sync.json is behind the backend: run this again with --write.')
const types = readFileSync(path.join(src, 'offline.ts'), 'utf8')
for (const [name, schema] of Object.entries(schemas))
  if (!types.includes(`  ${schema['x-sync'].model}: components['schemas']['${name}']`))
    problems.push(`DeviceTables in src/offline.ts lacks ${schema['x-sync'].model}, which is ${name}.`)

for (const problem of problems) console.error(`sync-check: ${problem}`)
if (problems.length) process.exitCode = 1
