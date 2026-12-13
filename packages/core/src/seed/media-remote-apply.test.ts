import { mkdtemp, readdir, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { prepareAsset } from './media'
import { buildRemotePlan } from './media-remote'
import { applyRemote } from './media-remote-apply'

const jpeg = (salt: number) => {
  const be16 = (n: number) => [(n >> 8) & 0xff, n & 0xff]
  return new Uint8Array([0xff, 0xd8, 0xff, 0xc0, ...be16(17), 8, ...be16(10), ...be16(10), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xda, ...be16(12), 3, 1, 0, 2, 0x11, 3, 0x11, 0, 0x3f, 0, 0x12, salt, 0xff, 0xd9])
}

let root: string
beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'sbi-apply-test-'))
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

async function setup() {
  const files = [1, 2].map((n) => ({ name: `foto${n}`, type: 'image/jpeg', bytes: jpeg(n) }))
  const plan = buildRemotePlan(await Promise.all(files.map(prepareAsset)))
  return { plan, bytes: new Map(files.map((f) => [f.name, f.bytes])) }
}

describe('applyRemote', () => {
  it('removes its temp directory and rethrows when an upload fails', async () => {
    const { plan, bytes } = await setup()
    const calls: string[] = []
    const run = async (args: string[]) => {
      calls.push(args.slice(0, 3).join(' '))
      if (args[0] === 'r2') throw new Error('wrangler r2 object put failed')
      return '[{"results":[]}]'
    }
    await expect(applyRemote({ plan, bytes, bucket: 'b', database: 'd', config: 'c', run, log: () => {}, tmpRoot: root })).rejects.toThrow(/r2 object put failed/)
    expect(await readdir(root)).toEqual([])
    expect(calls.filter((c) => c.startsWith('d1 execute'))).toHaveLength(1) // only the read-only presence query
  })

  it('removes its temp directory when the SQL step fails', async () => {
    const { plan, bytes } = await setup()
    const run = async (args: string[]) => {
      if (args.includes('--file') && args[0] === 'd1') throw new Error('d1 failed')
      return '[{"results":[]}]'
    }
    await expect(applyRemote({ plan, bytes, bucket: 'b', database: 'd', config: 'c', run, log: () => {}, tmpRoot: root })).rejects.toThrow(/d1 failed/)
    expect(await readdir(root)).toEqual([])
  })

  it('on success also leaves nothing behind and skips objects whose row exists', async () => {
    const { plan, bytes } = await setup()
    const puts: string[] = []
    const run = async (args: string[]) => {
      if (args[0] === 'r2') puts.push(args[3]!)
      if (args.includes('--command') && /FROM media WHERE key IN/.test(args[args.indexOf('--command') + 1]!)) return `[{"results":[{"key":"${plan.uploads[0]!.key}"}]}]`
      return '[{"results":[{"n":0}]}]'
    }
    const lines: string[] = []
    await applyRemote({ plan, bytes, bucket: 'b', database: 'd', config: 'c', run, log: (l) => lines.push(l), tmpRoot: root })
    expect(puts).toEqual([`b/${plan.uploads[1]!.key}`])
    expect(lines.some((l) => l.startsWith('already present'))).toBe(true)
    expect(await readdir(root)).toEqual([])
  })
})
