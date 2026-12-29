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

const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))

describe('useDebouncedValue', () => {
  it('returns the first value immediately', () => {
    expect(setup().result.current).toBe('a')
  })

  it('updates once the delay has passed', () => {
    const { result, rerender } = setup()
    rerender({ value: 'ab' })

    advance(299)
    expect(result.current).toBe('a')
    advance(1)
    expect(result.current).toBe('ab')
  })

  it('restarts the delay on every change', () => {
    const { result, rerender } = setup()
    rerender({ value: 'ab' })
    advance(200)
    rerender({ value: 'abc' })
    advance(299)
    expect(result.current).toBe('a')

    advance(1)
    expect(result.current).toBe('abc')
  })
})
