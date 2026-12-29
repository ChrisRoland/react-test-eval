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

const render = () =>
  renderHook(({ value }) => useDebouncedValue(value, 300), { initialProps: { value: 'a' } })

describe('useDebouncedValue', () => {
  it('returns the first value immediately', () => {
    expect(render().result.current).toBe('a')
  })

  it('restarts the wait on every change and skips intermediate values', () => {
    const { result, rerender } = render()

    rerender({ value: 'ab' })
    wait(299)
    expect(result.current).toBe('a')

    rerender({ value: 'abc' })
    wait(299)
    expect(result.current).toBe('a')

    wait(1)
    expect(result.current).toBe('abc')
  })

  it('keeps the old value if the change is undone in time', () => {
    const { result, rerender } = render()

    rerender({ value: 'ab' })
    wait(200)
    rerender({ value: 'a' })
    wait(1000)
    expect(result.current).toBe('a')
  })

  it('clears its timer on unmount', () => {
    const { rerender, unmount } = render()
    rerender({ value: 'ab' })
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
