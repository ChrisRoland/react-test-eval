import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDebouncedValue } from './useDebouncedValue'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

function setup() {
  return renderHook(({ value }) => useDebouncedValue(value, 300), {
    initialProps: { value: 'a' },
  })
}

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))

describe('useDebouncedValue', () => {
  it('returns the first value straight away', () => {
    expect(setup().result.current).toBe('a')
  })

  it('updates only after the delay', () => {
    const { result, rerender } = setup()
    rerender({ value: 'ab' })

    wait(299)
    expect(result.current).toBe('a')
    wait(1)
    expect(result.current).toBe('ab')
  })

  it('restarts the delay on each change', () => {
    const { result, rerender } = setup()
    rerender({ value: 'ab' })
    wait(200)
    rerender({ value: 'abc' })
    wait(299)
    expect(result.current).toBe('a')
    wait(1)
    expect(result.current).toBe('abc')
  })

  it('leaves no timer behind after unmounting', () => {
    const { rerender, unmount } = setup()
    rerender({ value: 'ab' })
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
