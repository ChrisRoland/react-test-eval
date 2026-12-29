import { describe, expect, it } from 'vitest'
import { validateTicket } from './validateTicket'

const validate = (subject: string, email = 'sam@example.com') =>
  validateTicket({ subject, email, priority: 'normal' })

describe('validateTicket', () => {
  it('returns no errors for valid input', () => {
    expect(validate('Broken keyboard')).toEqual({})
  })

  it.each([
    ['', 'Enter at least 5 characters.'],
    ['abcd', 'Enter at least 5 characters.'],
    ['  abcd    ', 'Enter at least 5 characters.'],
    ['a'.repeat(81), 'Use 80 characters or fewer.'],
  ])('rejects the subject %j', (subject, message) => {
    expect(validate(subject).subject).toBe(message)
  })

  it.each(['abcde', 'a'.repeat(80), `  ${'a'.repeat(80)}  `])(
    'accepts the subject %j',
    (subject) => {
      expect(validate(subject).subject).toBeUndefined()
    },
  )

  it.each(['', 'sam', 'sam@', '@example.com', 'sam@example', 'sa m@example.com', 'a@@b.com'])(
    'rejects the email %j',
    (email) => {
      expect(validate('Broken keyboard', email).email).toBe('Enter a valid email address.')
    },
  )

  it('ignores whitespace around the email', () => {
    expect(validate('Broken keyboard', '  sam@example.com  ')).toEqual({})
  })

  it('reports both errors at once', () => {
    expect(Object.keys(validate('', ''))).toEqual(['subject', 'email'])
  })
})
