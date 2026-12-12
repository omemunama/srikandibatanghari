import { describe, expect, it } from 'vitest'
import { ApiError } from '@/api/client'
import { createQueryClient } from './queryClient'

describe('createQueryClient retry rule', () => {
  const retry = createQueryClient().getDefaultOptions().queries!.retry as (count: number, error: Error) => boolean

  it('never retries a client error', () => {
    for (const status of [400, 401, 403, 404, 422, 429]) expect(retry(0, new ApiError(status, 'x'))).toBe(false)
  })

  it('retries a network or server failure once', () => {
    expect(retry(0, new ApiError(0, 'network'))).toBe(true)
    expect(retry(0, new ApiError(500, 'server_error'))).toBe(true)
    expect(retry(1, new ApiError(500, 'server_error'))).toBe(false)
  })
})
