import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDebouncedValue } from './useDebouncedValue'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))

function setup() {
  return renderHook(({ value }) => useDebouncedValue(value, 300), {
    initialProps: { value: 'a' },
  })
}

describe('useDebouncedValue', () => {
  it('returns the first value at once', () => {
    expect(setup().result.current).toBe('a')
  })

  it('restarts the wait on every change and delivers only the last value', () => {
    const { result, rerender } = setup()

    rerender({ value: 'ab' })
    wait(299)
    expect(result.current).toBe('a')

    rerender({ value: 'abc' })
    wait(299)
    expect(result.current).toBe('a')

    wait(1)
    expect(result.current).toBe('abc')
  })

  it('keeps the old value when a change is undone during the wait', () => {
    const { result, rerender } = setup()

    rerender({ value: 'ab' })
    wait(200)
    rerender({ value: 'a' })
    wait(300)
    expect(result.current).toBe('a')
  })

  it('leaves no timer behind when unmounted', () => {
    const { rerender, unmount } = setup()

    rerender({ value: 'ab' })
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
