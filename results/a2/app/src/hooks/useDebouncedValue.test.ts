import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDebouncedValue } from './useDebouncedValue'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

function render() {
  return renderHook(({ value }) => useDebouncedValue(value, 300), {
    initialProps: { value: 'a' },
  })
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

describe('useDebouncedValue', () => {
  it('returns the initial value immediately', () => {
    expect(render().result.current).toBe('a')
  })

  it('updates only after the delay', () => {
    const { result, rerender } = render()
    rerender({ value: 'b' })

    advance(299)
    expect(result.current).toBe('a')

    advance(1)
    expect(result.current).toBe('b')
  })

  it('restarts the delay on every change', () => {
    const { result, rerender } = render()
    rerender({ value: 'b' })
    advance(200)
    rerender({ value: 'c' })

    advance(299)
    expect(result.current).toBe('a')

    advance(1)
    expect(result.current).toBe('c')
  })

  it('clears its timer on unmount', () => {
    const { rerender, unmount } = render()
    rerender({ value: 'b' })

    unmount()

    expect(vi.getTimerCount()).toBe(0)
  })
})
