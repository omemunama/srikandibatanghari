import { describe, expect, it } from 'vitest'
import { ApiError } from '@/api/client'
import { describeError, fieldMessage, uploadReasonText } from './errors'

describe('describeError', () => {
  it('never shows the server message, which may be English', () => {
    const err = new ApiError(500, 'server_error', 'Internal Server Error: D1_ERROR boom')
    const text = describeError(err, 'save')
    expect(text).not.toMatch(/boom|Internal/)
    expect(text).toMatch(/server/i)
  })

  it('explains a network failure', () => {
    expect(describeError(new ApiError(0, 'network', 'Failed to fetch'), 'save')).toContain('Tidak dapat terhubung')
  })

  it('maps 404 on delete to "already gone"', () => {
    expect(describeError(new ApiError(404, 'not_found'), 'delete')).toContain('sudah tidak ada')
  })

  it('maps 409 to a conflict message', () => {
    expect(describeError(new ApiError(409, 'in_use'), 'delete')).toMatch(/dipakai|berubah/)
  })

  it('maps 429 with the Retry-After seconds', () => {
    const err = new ApiError(429, 'rate_limited', undefined, undefined, 42)
    expect(describeError(err, 'upload')).toContain('42 detik')
  })

  it('maps 413 differently for upload and save', () => {
    expect(describeError(new ApiError(413, 'payload_too_large'), 'upload')).toContain('10 MB')
    expect(describeError(new ApiError(413, 'payload_too_large'), 'save')).toMatch(/terlalu besar/)
  })

  it('maps 422 on upload through the file reason', () => {
    const err = new ApiError(422, 'validation', undefined, { file: 'content_mismatch' })
    expect(describeError(err, 'upload')).toContain('tidak sesuai')
  })

  it('handles non-ApiError values', () => {
    expect(describeError(new Error('English failure'), 'save')).not.toContain('English')
  })
})

describe('fieldMessage', () => {
  it('keeps Indonesian messages', () => {
    expect(fieldMessage('Wajib diisi')).toBe('Wajib diisi')
    expect(fieldMessage('Slug sudah dipakai')).toBe('Slug sudah dipakai')
  })

  it('replaces default English zod messages', () => {
    expect(fieldMessage('Invalid input: expected string, received undefined')).toBe('Isian tidak valid')
    expect(fieldMessage('Too big: expected string to have <=200 characters')).toBe('Isian tidak valid')
  })
})

describe('uploadReasonText', () => {
  it('maps every server reason and falls back for unknown ones', () => {
    for (const r of ['empty', 'too_large', 'type_not_allowed', 'content_mismatch', 'single_file_only', 'required']) {
      expect(uploadReasonText(r)).toMatch(/[a-z]/)
      expect(uploadReasonText(r)).not.toBe(r)
    }
    expect(uploadReasonText('wat')).toContain('ditolak')
  })
})
