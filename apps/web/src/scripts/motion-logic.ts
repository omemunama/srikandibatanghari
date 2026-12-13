/**
 * Pure decisions behind scripts/animations.ts, kept apart so they can be unit tested without a DOM.
 */

/** A7 (direction.md 8.2): the page curtain plays only on a forward navigation to another page. */
export function wantsCurtain(n: { reducedMotion: boolean; navigationType: string; from: URL; to: URL }): boolean {
  if (n.reducedMotion || n.navigationType === 'traverse') return false
  return !(n.from.pathname === n.to.pathname && n.from.search === n.to.search)
}

/**
 * Whether the curtain was really closed by this navigation. Only then does `astro:after-swap`
 * keep the new page covered and `astro:page-load` open it, so back/forward never shows it.
 */
export function createCurtainState() {
  let closed = false
  return {
    closed() {
      closed = true
    },
    coverAfterSwap(): boolean {
      return closed
    },
    /** Read and clear: true at most once per closed curtain. */
    finish(): boolean {
      const was = closed
      closed = false
      return was
    },
    reset() {
      closed = false
    },
  }
}
export type CurtainState = ReturnType<typeof createCurtainState>

/**
 * The `event.loader` replacement: close the curtain while the next page loads. A failing load
 * resets the state (so nothing stays covered) and rethrows for the router to handle.
 */
export function curtainLoader(
  curtainIn: () => Promise<void>,
  load: () => Promise<void>,
  state: CurtainState,
  onFail: () => void = () => {},
): () => Promise<void> {
  return async () => {
    state.closed()
    try {
      await Promise.all([curtainIn(), load()])
    } catch (err) {
      state.reset()
      onFail()
      throw err
    }
  }
}

/** Run the hero intro; whatever happens, `done` (which reveals the content) runs afterwards. */
export function runIntroGuarded(intro: () => void, done: () => void, log: (msg: string, err: unknown) => void = console.error): void {
  try {
    intro()
  } catch (err) {
    log('hero intro failed; showing the static hero', err)
  } finally {
    done()
  }
}
