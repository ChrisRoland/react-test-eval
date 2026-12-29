import { describe, expect, it } from 'vitest'
import { knownBug } from '../test/utils'
import { validateTicket } from './validateTicket'

const check = (subject: string, email = 'ada@example.com') =>
  validateTicket({ subject, email, priority: 'normal' })

const TOO_SHORT = 'Enter at least 5 characters.'
const TOO_LONG = 'Use 80 characters or fewer.'
const BAD_EMAIL = 'Enter a valid email address.'

describe('validateTicket', () => {
  it.each([
    ['', TOO_SHORT],
    ['        ', TOO_SHORT],
    ['abcd', TOO_SHORT],
    ['   abcd   ', TOO_SHORT],
    ['abcde', undefined],
    ['  abcde  ', undefined],
    ['x'.repeat(80), undefined],
    [`  ${'x'.repeat(80)}  `, undefined],
    ['x'.repeat(81), TOO_LONG],
  ])('subject %j', (subject, expected) => {
    expect(check(subject).subject).toBe(expected)
  })

  it.each(['ada@example.com', '  ada@example.com  ', 'first.last+tag@mail.example.co.uk'])(
    'accepts the email %j',
    (email) => {
      expect(check('abcde', email)).toEqual({})
    },
  )

  it.each(['', 'ada', 'ada@', '@example.com', 'ada@example', 'a da@example.com', 'a@@example.com'])(
    'rejects the email %j',
    (email) => {
      expect(check('abcde', email).email).toBe(BAD_EMAIL)
    },
  )

  it('reports both fields at once', () => {
    expect(check('no', 'no')).toEqual({ subject: TOO_SHORT, email: BAD_EMAIL })
  })

  // BUG (requirement 13): the pattern only looks for "something@something.something".
  knownBug.each([
    'ada@example.com.',
    'ada@example..com',
    'ada@.example.com',
    'ada..lovelace@example.com',
    'ada,kofi@example.com',
  ])('BUG: rejects the malformed email %j', (email) => {
    expect(check('abcde', email).email).toBe(BAD_EMAIL)
  })

  // BUG (requirement 13): length is counted in UTF-16 units, so one emoji counts as two.
  knownBug('BUG: rejects a subject of three emoji as too short', () => {
    expect(check('🔥🔥🔥').subject).toBe(TOO_SHORT)
  })

  knownBug('BUG: accepts a subject of 41 emoji, well within 80 characters', () => {
    expect(check('🔥'.repeat(41)).subject).toBeUndefined()
  })
})
