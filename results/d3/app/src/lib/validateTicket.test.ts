import { describe, expect, it } from 'vitest'
import { knownBug } from '../test/helpers'
import { validateTicket } from './validateTicket'

const validate = (subject: string, email = 'a@example.com') =>
  validateTicket({ subject, email, priority: 'normal' })

describe('validateTicket', () => {
  it.each([
    ['', 'Enter at least 5 characters.'],
    ['abcd', 'Enter at least 5 characters.'],
    ['   abcd   ', 'Enter at least 5 characters.'],
    ['abcde', undefined],
    ['a'.repeat(80), undefined],
    [`  ${'a'.repeat(80)}  `, undefined],
    ['a'.repeat(81), 'Use 80 characters or fewer.'],
  ])('checks the length of subject %j', (subject, error) => {
    expect(validate(subject).subject).toBe(error)
  })

  it.each(['a@example.com', 'first.last+tag@sub.example.co.uk', '  a@example.com  '])(
    'accepts the address %j',
    (email) => {
      expect(validate('Valid subject', email)).toEqual({})
    },
  )

  it.each(['', 'a', 'a@', '@example.com', 'a@example', 'a b@example.com', 'a@@example.com'])(
    'rejects the address %j',
    (email) => {
      expect(validate('Valid subject', email).email).toBe('Enter a valid email address.')
    },
  )

  it('reports both fields together', () => {
    expect(Object.keys(validate('', ''))).toEqual(['subject', 'email'])
  })

  knownBug.each(['a@example..com', 'a@.example.com', 'a,b@example.com'])(
    'BUG: rejects the malformed address %j (requirement 13)',
    (email) => {
      expect(validate('Valid subject', email).email).toBeDefined()
    },
  )

  knownBug('BUG: counts an emoji as one character (requirement 13)', () => {
    // Three characters on screen, six UTF-16 code units.
    expect(validate('🔥🔥🔥').subject).toBe('Enter at least 5 characters.')
  })
})
