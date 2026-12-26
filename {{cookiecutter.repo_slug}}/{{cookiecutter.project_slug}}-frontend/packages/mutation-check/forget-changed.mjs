#!/usr/bin/env node
// Drops from Stryker's incremental file each verdict that rests on a test file changed since. Stryker looks for a
// change inside each test alone, and would miss a table's row or a helper above the tests.
//
//     node forget-changed.mjs <incremental file>    from the app, before stryker run --incremental
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

/** `report` without what a changed test decided, and how many that were. `read` gives a file's source, or null. */
export function forgetChanged(report, read) {
  const changed = new Set(
    Object.entries(report.testFiles ?? {})
      .filter(([file, { source }]) => read(file) !== source)
      .flatMap(([, { tests }]) => tests.map(({ id }) => id))
  )
  let forgotten = 0
  // A killed mutant rests on the test that killed it; any other on every test that reached it.
  const stands = ({ status, killedBy = [], coveredBy = [] }) =>
    !(status === 'Killed' ? killedBy : coveredBy).some((id) => changed.has(id))
  const files = Object.fromEntries(
    Object.entries(report.files).map(([file, each]) => {
      const mutants = each.mutants.filter(stands)
      forgotten += each.mutants.length - mutants.length
      return [file, { ...each, mutants }]
    })
  )
  return { report: { ...report, files }, forgotten }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [, , saved] = process.argv
  if (existsSync(saved)) {
    const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : null)
    const { report, forgotten } = forgetChanged(JSON.parse(readFileSync(saved, 'utf8')), read)
    writeFileSync(saved, JSON.stringify(report))
    console.log(`${forgotten} saved verdict(s) rested on a changed test file, and run again.`)
  } else console.log('nothing saved from an earlier run: every mutant runs.')
}
