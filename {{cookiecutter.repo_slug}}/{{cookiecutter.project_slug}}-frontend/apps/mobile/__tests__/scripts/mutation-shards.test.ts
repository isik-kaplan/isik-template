import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(__dirname, '../..')
const { mutate } = jest.requireActual<{ mutate: string[] }>('../../stryker.config.json')

function cli(...args: string[]) {
  const { stdout, stderr, status } = spawnSync('node', [join(ROOT, 'scripts/mutation-shards.mjs'), ...args], {
    encoding: 'utf8',
  })
  return { out: stdout.trim(), said: stderr, code: status }
}

const shards = JSON.parse(cli('--json').out) as string[]
const patterns = new Map(shards.map((shard) => [shard, cli(shard).out.split(',')]))

function sources(folder: string): string[] {
  return readdirSync(join(ROOT, folder), { withFileTypes: true }).flatMap((entry) => {
    const file = `${folder}/${entry.name}`
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sources(file)
    return /\.tsx?$/.test(file) && !file.endsWith('.d.ts') ? [file] : []
  })
}

describe('mutation shards', () => {
  it('mutates every file the whole-tree run would, each in one shard', () => {
    const folders = new Set(mutate.filter((each) => !each.startsWith('!')).map((each) => each.split('/')[0]))
    const files = [...folders].flatMap(sources)
    const named = [...patterns.values()].flat().filter((each) => !each.startsWith('!'))

    expect(files.length).toBeGreaterThan(0)
    expect(named.sort()).toEqual(files.map((file) => file.replace(/[()[\]]/g, '?')).sort())
  })

  it('leaves no shard empty, and carries over the exclusions --mutate would otherwise drop', () => {
    const excluded = mutate.filter((each) => each.startsWith('!'))
    for (const each of patterns.values()) {
      expect(each.length).toBeGreaterThan(excluded.length)
      expect(each.slice(-excluded.length)).toEqual(excluded)
    }
  })

  it.each([[], ['nonsense'], ['toString']])('refuses an unknown shard %j rather than mutating nothing', (...args) => {
    const { said, code } = cli(...args)
    expect(code).toBe(2)
    expect(said).toContain('unknown shard')
  })
})
