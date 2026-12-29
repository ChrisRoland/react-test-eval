import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDebouncedValue } from './useDebouncedValue'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

const tick = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
const setup = () =>
  renderHook(({ value, delay }) => useDebouncedValue(value, delay), {
    initialProps: { value: 'a', delay: 300 },
  })

describe('useDebouncedValue', () => {
  it('returns the first value immediately', () => {
    expect(setup().result.current).toBe('a')
  })

  it('restarts the wait on every change and only delivers the last value', () => {
    const { result, rerender } = setup()

    rerender({ value: 'ab', delay: 300 })
    tick(299)
    expect(result.current).toBe('a')

    rerender({ value: 'abc', delay: 300 })
    tick(299)
    expect(result.current).toBe('a')

    tick(1)
    expect(result.current).toBe('abc')
  })

  it('never delivers a value that was undone before the delay passed', () => {
    const { result, rerender } = setup()
    rerender({ value: 'ab', delay: 300 })
    tick(100)
    rerender({ value: 'a', delay: 300 })
    tick(1000)
    expect(result.current).toBe('a')
  })

  it('cancels its timer when unmounted', () => {
    const { rerender, unmount } = setup()
    rerender({ value: 'ab', delay: 300 })
    expect(vi.getTimerCount()).toBe(1)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
