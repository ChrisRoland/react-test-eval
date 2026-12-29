import { describe, expect, it } from 'vitest'
import { validateTicket } from './validateTicket'

const validate = (subject: string, email = 'ada@example.com') =>
  validateTicket({ subject, email, priority: 'normal' })

describe('validateTicket', () => {
  it.each([5, 80])('accepts a subject of %i characters', (length) => {
    expect(validate('a'.repeat(length))).toEqual({})
  })

  it('rejects a subject of 4 characters', () => {
    expect(validate('abcd').subject).toBe('Enter at least 5 characters.')
  })

  it('rejects a subject of 81 characters', () => {
    expect(validate('a'.repeat(81)).subject).toBe('Use 80 characters or fewer.')
  })

  it('ignores surrounding spaces when counting', () => {
    expect(validate('  abcd  ').subject).toBeDefined()
    expect(validate(`  ${'a'.repeat(80)}  `)).toEqual({})
  })

  it.each(['ada@example.com', 'a.b+c@mail.example.co.uk', '  ada@example.com  '])(
    'accepts the email %j',
    (email) => {
      expect(validate('Printer', email).email).toBeUndefined()
    },
  )

  it.each(['', 'ada', 'ada@', '@example.com', 'ada@example', 'a da@example.com', 'a@@example.com'])(
    'rejects the email %j',
    (email) => {
      expect(validate('Printer', email).email).toBe('Enter a valid email address.')
    },
  )

  // KNOWN BUG (requirement 13): the pattern lets empty domain labels through.
  // `it.fails` passes while the bug exists. Change to `it` once it is fixed.
  it.fails.each(['ada@example..com', 'ada@.example.com', 'ada@example.com.'])(
    'rejects the malformed domain in %j',
    (email) => {
      expect(validate('Printer', email).email).toBe('Enter a valid email address.')
    },
  )

  it('reports both fields at once', () => {
    expect(Object.keys(validate('', ''))).toEqual(['subject', 'email'])
  })
})
