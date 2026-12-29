import { describe, expect, it } from 'vitest'
import { validateTicket } from './validateTicket'

const check = (subject: string, email = 'sam@example.com') =>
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
  ])('subject %j', (subject, message) => {
    expect(check(subject).subject).toBe(message)
  })

  it.each(['sam@example.com', '  sam@example.com  ', 'sam+tag@mail.example.co.uk'])(
    'accepts the email %j',
    (email) => {
      expect(check('Valid subject', email)).toEqual({})
    },
  )

  it.each(['', 'sam', 'sam@', '@example.com', 'sam@example', 'sam @example.com', 'a@b@c.com'])(
    'rejects the email %j',
    (email) => {
      expect(check('Valid subject', email).email).toBe('Enter a valid email address.')
    },
  )

  it('reports both fields at once', () => {
    expect(Object.keys(check('', ''))).toEqual(['subject', 'email'])
  })

  // BUG: length counts UTF-16 code units, so each emoji counts at least twice.
  it.fails('counts an emoji as one character', () => {
    expect(check('👍👍👍').subject).toBe('Enter at least 5 characters.')
  })
})
