import { describe, expect, it, vi } from 'vitest'
import { createCurtainState, curtainLoader, runIntroGuarded, wantsCurtain } from './motion-logic'

const u = (s: string) => new URL(s, 'http://localhost:8787')
const nav = (over: Partial<Parameters<typeof wantsCurtain>[0]> = {}) => ({
  reducedMotion: false,
  navigationType: 'push',
  from: u('/'),
  to: u('/en/'),
  ...over,
})

describe('wantsCurtain (A7 exceptions)', () => {
  it('forward click to another page plays the curtain', () => expect(wantsCurtain(nav())).toBe(true))
  it('back/forward (traverse) never plays it', () => expect(wantsCurtain(nav({ navigationType: 'traverse' }))).toBe(false))
  it('a hash-only link on the same page never plays it', () =>
    expect(wantsCurtain(nav({ from: u('/en/'), to: u('/en/#isi') }))).toBe(false))
  it('reduced motion never plays it', () => expect(wantsCurtain(nav({ reducedMotion: true }))).toBe(false))
})

describe('curtain state across a navigation', () => {
  it('forward: closed in before-preparation, so after-swap covers and page-load opens once', async () => {
    const state = createCurtainState()
    const loader = curtainLoader(async () => {}, async () => {}, state)
    await loader()
    expect(state.coverAfterSwap()).toBe(true)
    expect(state.finish()).toBe(true)
    expect(state.finish()).toBe(false) // never twice
  })

  it('back/forward: nothing closed it, so after-swap does not cover and page-load plays nothing', () => {
    const state = createCurtainState()
    expect(state.coverAfterSwap()).toBe(false)
    expect(state.finish()).toBe(false)
  })

  it('a navigation that fails resets the flag (and rethrows)', async () => {
    const state = createCurtainState()
    const onFail = vi.fn()
    const loader = curtainLoader(async () => {}, async () => Promise.reject(new Error('offline')), state, onFail)
    await expect(loader()).rejects.toThrow('offline')
    expect(state.coverAfterSwap()).toBe(false)
    expect(onFail).toHaveBeenCalledOnce()
  })

  it('reset clears a flag left by an aborted navigation', async () => {
    const state = createCurtainState()
    await curtainLoader(async () => {}, async () => {}, state)()
    state.reset()
    expect(state.coverAfterSwap()).toBe(false)
  })
})

describe('runIntroGuarded', () => {
  it('reveals the content even when the intro throws (e.g. SplitText.create fails)', () => {
    const done = vi.fn()
    const log = vi.fn()
    runIntroGuarded(() => {
      throw new Error('SplitText failed')
    }, done, log)
    expect(done).toHaveBeenCalledOnce()
    expect(log).toHaveBeenCalledOnce()
  })

  it('reveals the content after a normal intro', () => {
    const done = vi.fn()
    runIntroGuarded(() => {}, done, vi.fn())
    expect(done).toHaveBeenCalledOnce()
  })
})
