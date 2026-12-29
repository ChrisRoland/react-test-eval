import { describe, expect, it } from 'vitest'
import { knownBug } from '../test/knownBug'
import { validateTicket } from './validateTicket'

const validate = (subject: string, email = 'ada@example.com') =>
  validateTicket({ subject, email, priority: 'normal' })

const TOO_SHORT = 'Enter at least 5 characters.'
const TOO_LONG = 'Use 80 characters or fewer.'
const BAD_EMAIL = 'Enter a valid email address.'

describe('validateTicket', () => {
  it.each([
    ['', TOO_SHORT],
    ['abcd', TOO_SHORT],
    ['abcde', undefined],
    ['a'.repeat(80), undefined],
    ['a'.repeat(81), TOO_LONG],
    ['        ', TOO_SHORT],
    ['   abcd   ', TOO_SHORT],
    [`   ${'a'.repeat(80)}   `, undefined],
    ['ab cd', undefined],
  ])('checks the length of subject %j', (subject, error) => {
    expect(validate(subject).subject).toBe(error)
  })

  it.each(['ada@example.com', '  ada@example.com  ', 'a.b+tag@mail.example.co.uk'])(
    'accepts the email %j',
    (email) => {
      expect(validate('Valid subject', email)).toEqual({})
    },
  )

  it.each(['', 'ada', 'ada@', '@example.com', 'ada@example', 'a da@example.com', 'a@@example.com'])(
    'rejects the email %j',
    (email) => {
      expect(validate('Valid subject', email)).toEqual({ email: BAD_EMAIL })
    },
  )

  it('reports both fields at once', () => {
    expect(validate('', '')).toEqual({ subject: TOO_SHORT, email: BAD_EMAIL })
  })

  describe('known bugs', () => {
    knownBug('rejects an email with consecutive dots in the domain', () => {
      expect(validate('Valid subject', 'ada@example..com').email).toBe(BAD_EMAIL)
    })

    knownBug('rejects an email whose domain starts with a dot', () => {
      expect(validate('Valid subject', 'ada@.example.com').email).toBe(BAD_EMAIL)
    })

    knownBug('rejects an email containing a comma', () => {
      expect(validate('Valid subject', 'ada,bob@example.com').email).toBe(BAD_EMAIL)
    })

    knownBug('counts an emoji as one character for the minimum', () => {
      expect(validate('🔥🔥🔥').subject).toBe(TOO_SHORT)
    })

    knownBug('counts an emoji as one character for the maximum', () => {
      expect(validate('🔥'.repeat(41)).subject).toBeUndefined()
    })
  })
})
