import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDebouncedValue } from './useDebouncedValue'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })

function setup() {
  return renderHook(({ value }) => useDebouncedValue(value, 300), {
    initialProps: { value: 'a' },
  })
}

describe('useDebouncedValue', () => {
  it('returns the initial value immediately', () => {
    expect(setup().result.current).toBe('a')
  })

  it('updates only after the delay', () => {
    const { result, rerender } = setup()
    rerender({ value: 'b' })

    advance(299)
    expect(result.current).toBe('a')
    advance(1)
    expect(result.current).toBe('b')
  })

  it('restarts the delay on each change', () => {
    const { result, rerender } = setup()
    rerender({ value: 'b' })
    advance(200)
    rerender({ value: 'c' })

    advance(299)
    expect(result.current).toBe('a')
    advance(1)
    expect(result.current).toBe('c')
  })

  it('clears its timer on unmount', () => {
    const { rerender, unmount } = setup()
    rerender({ value: 'b' })
    unmount()

    expect(vi.getTimerCount()).toBe(0)
  })
})
