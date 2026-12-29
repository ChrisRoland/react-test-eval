import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tick } from '../test/timers'
import { useDebouncedValue } from './useDebouncedValue'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

function setup() {
  return renderHook(({ value }) => useDebouncedValue(value, 300), {
    initialProps: { value: 'a' },
  })
}

describe('useDebouncedValue', () => {
  it('returns the first value at once', () => {
    expect(setup().result.current).toBe('a')
  })

  it('updates only after the full delay', async () => {
    const { result, rerender } = setup()
    rerender({ value: 'b' })
    await tick(299)
    expect(result.current).toBe('a')
    await tick(1)
    expect(result.current).toBe('b')
  })

  it('restarts the delay on each change and skips in-between values', async () => {
    const { result, rerender } = setup()
    rerender({ value: 'b' })
    await tick(200)
    rerender({ value: 'c' })
    await tick(200)
    expect(result.current).toBe('a')
    await tick(100)
    expect(result.current).toBe('c')
  })

  it('keeps working after a first update, including changing back', async () => {
    const { result, rerender } = setup()
    rerender({ value: 'b' })
    await tick(300)
    rerender({ value: 'a' })
    await tick(300)
    expect(result.current).toBe('a')
  })

  it('cancels its timer on unmount', () => {
    const { rerender, unmount } = setup()
    rerender({ value: 'b' })
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
