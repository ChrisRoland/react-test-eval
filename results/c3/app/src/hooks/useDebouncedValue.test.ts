import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDebouncedValue } from './useDebouncedValue'

const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
const setup = () =>
  renderHook(({ value }) => useDebouncedValue(value, 300), { initialProps: { value: 'a' } })

describe('useDebouncedValue', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('returns the first value at once', () => {
    expect(setup().result.current).toBe('a')
  })

  it('waits for the full delay after the last change, then works again', () => {
    const { result, rerender } = setup()
    rerender({ value: 'ab' })
    advance(200)
    rerender({ value: 'abc' })
    advance(299)
    expect(result.current).toBe('a')
    advance(1)
    expect(result.current).toBe('abc')

    rerender({ value: 'z' })
    advance(300)
    expect(result.current).toBe('z')
  })

  it('never emits a value that was undone before the delay', () => {
    const { result, rerender } = setup()
    rerender({ value: 'ab' })
    advance(100)
    rerender({ value: 'a' })
    advance(1000)
    expect(result.current).toBe('a')
  })

  it('clears its timer on unmount', () => {
    const { rerender, unmount } = setup()
    rerender({ value: 'b' })
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
