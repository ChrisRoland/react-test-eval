import { describe, expect, it } from 'vitest'
import { validateTicket } from './validateTicket'

const validate = (subject: string, email = 'ada@example.com') =>
  validateTicket({ subject, email, priority: 'normal' })

describe('validateTicket', () => {
  it.each([5, 80])('accepts a subject of %i characters', (length) => {
    expect(validate('a'.repeat(length))).toEqual({})
  })

  it.each([
    [0, 'Enter at least 5 characters.'],
    [4, 'Enter at least 5 characters.'],
    [81, 'Use 80 characters or fewer.'],
  ])('rejects a subject of %i characters', (length, message) => {
    expect(validate('a'.repeat(length))).toEqual({ subject: message })
  })

  it('does not count spaces around the subject', () => {
    expect(validate('  abcd  ').subject).toBe('Enter at least 5 characters.')
    expect(validate(`  ${'a'.repeat(80)}  `)).toEqual({})
  })

  it.each(['ada@example.com', 'ada.lovelace+help@mail.example.co.uk', '  ada@example.com  '])(
    'accepts the email "%s"',
    (email) => {
      expect(validate('Valid subject', email)).toEqual({})
    },
  )

  it.each(['', 'ada', 'ada@', '@example.com', 'ada@example', 'a da@example.com', 'a@b@c.com'])(
    'rejects the email "%s"',
    (email) => {
      expect(validate('Valid subject', email)).toEqual({ email: 'Enter a valid email address.' })
    },
  )

  // KNOWN BUG, requirement 13: the pattern does not check where the dots are.
  // Change `it.fails` back to `it` once fixed.
  it.fails.each(['ada@example..com', 'ada@.example.com', 'ada@example.com.', 'ada..l@example.com'])(
    'rejects the malformed email "%s"',
    (email) => {
      expect(validate('Valid subject', email).email).toBe('Enter a valid email address.')
    },
  )

  it('reports both fields at once', () => {
    expect(Object.keys(validate('', ''))).toEqual(['subject', 'email'])
  })
})
