import { describe, expect, it } from 'vitest'
import { validateTicket } from './validateTicket'

const valid = { subject: 'Broken screen', email: 'a@example.com', priority: 'normal' as const }

describe('validateTicket', () => {
  it('accepts a valid ticket', () => {
    expect(validateTicket(valid)).toEqual({})
  })

  it.each([
    ['', 'Enter at least 5 characters.'],
    ['     ', 'Enter at least 5 characters.'],
    ['  abcd  ', 'Enter at least 5 characters.'],
    ['abcde', undefined],
    ['a'.repeat(80), undefined],
    [`  ${'a'.repeat(80)}  `, undefined],
    ['a'.repeat(81), 'Use 80 characters or fewer.'],
  ])('checks the trimmed length of subject %j', (subject, message) => {
    expect(validateTicket({ ...valid, subject }).subject).toBe(message)
  })

  it.each(['a@example.com', '  a@example.com  ', 'first.last+tag@sub.example.co'])(
    'accepts email %j',
    (email) => {
      expect(validateTicket({ ...valid, email }).email).toBeUndefined()
    },
  )

  it.each(['', 'a', 'a@', '@example.com', 'a@example', 'a b@example.com', 'a@@example.com'])(
    'rejects email %j',
    (email) => {
      expect(validateTicket({ ...valid, email }).email).toBe('Enter a valid email address.')
    },
  )

  it('reports both fields together, and fixing one keeps the other error', () => {
    const both = { ...valid, subject: 'x', email: 'x' }
    expect(Object.keys(validateTicket(both))).toEqual(['subject', 'email'])
    expect(Object.keys(validateTicket({ ...both, subject: valid.subject }))).toEqual(['email'])
  })

  // BUG: length is counted in UTF-16 units, so one emoji counts as two characters.
  it.fails('BUG: asks for 5 characters when given 3 emoji', () => {
    expect(validateTicket({ ...valid, subject: '🔥🔥🔥' }).subject).toBe(
      'Enter at least 5 characters.',
    )
  })

  it.fails('BUG: accepts a subject of 80 characters that includes an emoji', () => {
    expect(validateTicket({ ...valid, subject: `${'a'.repeat(79)}🔥` }).subject).toBeUndefined()
  })
})
