import { describe, expect, it } from 'vitest'
import { validateTicket } from './validateTicket'

const valid = { subject: 'Printer offline', email: 'ada@example.com', priority: 'normal' } as const

describe('validateTicket', () => {
  it('accepts a valid ticket', () => {
    expect(validateTicket(valid)).toEqual({})
  })

  it.each([
    ['', 'Enter at least 5 characters.'],
    ['abcd', 'Enter at least 5 characters.'],
    ['   abcd   ', 'Enter at least 5 characters.'],
    ['a'.repeat(81), 'Use 80 characters or fewer.'],
  ])('rejects the subject %j', (subject, message) => {
    expect(validateTicket({ ...valid, subject }).subject).toBe(message)
  })

  it.each(['abcde', 'a'.repeat(80), `   ${'a'.repeat(80)}   `])(
    'accepts the subject %j',
    (subject) => {
      expect(validateTicket({ ...valid, subject }).subject).toBeUndefined()
    },
  )

  it.each([
    '',
    'ada',
    'ada@',
    '@example.com',
    'ada@example',
    'ada lovelace@example.com',
    'ada@@example.com',
  ])('rejects the email %j', (email) => {
    expect(validateTicket({ ...valid, email }).email).toBe('Enter a valid email address.')
  })

  it.each(['ada@example.com', 'ada.l+help@mail.example.co.uk', '  ada@example.com  '])(
    'accepts the email %j',
    (email) => {
      expect(validateTicket({ ...valid, email }).email).toBeUndefined()
    },
  )

  // KNOWN BUG (requirement 13): the pattern allows empty labels in the domain.
  // Change `it.fails` to `it` once it is fixed.
  it.fails.each(['ada@example..com', 'ada@.example.com'])(
    'rejects the malformed email %j',
    (email) => {
      expect(validateTicket({ ...valid, email }).email).toBe('Enter a valid email address.')
    },
  )
})
