/**
 * The request body with a hard byte cap. Content-Length is checked up front
 * by the caller, but it can be absent or wrong, so the bytes are counted as
 * they stream in and the parse fails as soon as the cap is passed.
 */
export function capBody(body: ReadableStream<Uint8Array>, max: number) {
  let seen = 0
  let exceeded = false
  const stream = body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, ctl) {
        seen += chunk.byteLength
        if (seen > max) {
          exceeded = true
          ctl.error(new Error('body too large'))
          return
        }
        ctl.enqueue(chunk)
      },
    }),
  )
  return { stream, exceeded: () => exceeded }
}
