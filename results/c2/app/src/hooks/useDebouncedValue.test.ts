import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDebouncedValue } from './useDebouncedValue'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms))

describe('useDebouncedValue', () => {
  it('waits for a quiet period, restarting on every change, and keeps working afterwards', () => {
    const { result, rerender } = renderHook(({ value }) => useDebouncedValue(value, 300), {
      initialProps: { value: 'a' },
    })
    expect(result.current).toBe('a')

    rerender({ value: 'ab' })
    tick(200)
    rerender({ value: 'abc' })
    tick(299)
    expect(result.current).toBe('a')
    tick(1)
    expect(result.current).toBe('abc')

    rerender({ value: 'abcd' })
    tick(300)
    expect(result.current).toBe('abcd')
  })

  it('never emits a value that was undone within the delay', () => {
    const seen: string[] = []
    const { rerender } = renderHook(
      ({ value }) => {
        const debounced = useDebouncedValue(value, 300)
        seen.push(debounced)
        return debounced
      },
      { initialProps: { value: 'a' } },
    )
    rerender({ value: 'b' })
    tick(100)
    rerender({ value: 'a' })
    tick(1000)
    expect(seen).not.toContain('b')
  })
})
