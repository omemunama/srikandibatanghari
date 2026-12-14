import { renderHook, act } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { claimDrafts, clearAllDrafts, useFormDraft } from './useFormDraft'

const initial = { title: '', body: '' }

afterEach(() => vi.restoreAllMocks())

describe('useFormDraft', () => {
  it('restores saved values after remount', () => {
    const first = renderHook(() => useFormDraft('services:new', initial))
    act(() => first.result.current[1]({ title: 'Angkutan batubara', body: 'x' }))
    first.unmount()

    const second = renderHook(() => useFormDraft('services:new', initial))
    expect(second.result.current[0]).toEqual({ title: 'Angkutan batubara', body: 'x' })
  })

  it('clear removes the draft', () => {
    const first = renderHook(() => useFormDraft('services:new', initial))
    act(() => first.result.current[1]({ title: 'a', body: 'b' }))
    expect(window.sessionStorage.getItem('sbi-draft:services:new')).not.toBeNull()
    act(() => first.result.current[2]())
    expect(window.sessionStorage.getItem('sbi-draft:services:new')).toBeNull()
    expect(first.result.current[0]).toEqual(initial)
    first.unmount()

    const second = renderHook(() => useFormDraft('services:new', initial))
    expect(second.result.current[0]).toEqual(initial)
  })

  it('keeps drafts for different keys apart', () => {
    const a = renderHook(() => useFormDraft('a', 'x'))
    const b = renderHook(() => useFormDraft('b', 'x'))
    act(() => a.result.current[1]('changed'))
    expect(b.result.current[0]).toBe('x')
  })

  it('ignores a corrupt stored value and falls back to initial', () => {
    window.sessionStorage.setItem('sbi-draft:bad', '{not json')
    const { result } = renderHook(() => useFormDraft('bad', initial))
    expect(result.current[0]).toEqual(initial)
  })

  it('restores the latest edit when a full storage quota prevents writes but still allows reads', () => {
    const first = renderHook(() => useFormDraft('quota', 'init'))
    act(() => first.result.current[1]('older'))
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    act(() => first.result.current[1]('latest'))
    first.unmount()
    const next = renderHook(() => useFormDraft('quota', 'init'))
    expect(next.result.current[0]).toBe('latest')
    act(() => next.result.current[2]())
  })

  it('falls back to memory when sessionStorage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('denied')
    })
    const first = renderHook(() => useFormDraft('mem', 'init'))
    act(() => first.result.current[1]('draft'))
    expect(first.result.current[0]).toBe('draft')
    first.unmount()
    const second = renderHook(() => useFormDraft('mem', 'init'))
    expect(second.result.current[0]).toBe('draft')
    act(() => second.result.current[2]())
    expect(second.result.current[0]).toBe('init')
    const third = renderHook(() => useFormDraft('mem', 'init'))
    expect(third.result.current[0]).toBe('init')
  })
})

describe('clearAllDrafts', () => {
  it('removes only sbi-draft: keys', () => {
    window.sessionStorage.setItem('sbi-draft:a', '1')
    window.sessionStorage.setItem('sbi-draft:b', '2')
    window.sessionStorage.setItem('other', 'keep')
    clearAllDrafts()
    expect(window.sessionStorage.getItem('sbi-draft:a')).toBeNull()
    expect(window.sessionStorage.getItem('sbi-draft:b')).toBeNull()
    expect(window.sessionStorage.getItem('other')).toBe('keep')
  })
})

describe('claimDrafts', () => {
  it('keeps drafts for the same user and wipes them for a different one', () => {
    claimDrafts('a@x.id')
    window.sessionStorage.setItem('sbi-draft:a', '1')
    claimDrafts('a@x.id')
    expect(window.sessionStorage.getItem('sbi-draft:a')).toBe('1')
    claimDrafts('b@x.id')
    expect(window.sessionStorage.getItem('sbi-draft:a')).toBeNull()
  })
})
