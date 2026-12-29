import { describe, expect, it } from 'vitest'
import { validateTicket } from './validateTicket'

const valid = { subject: 'Broken screen', email: 'a@example.com', priority: 'normal' as const }

describe('validateTicket', () => {
  it('returns no errors for valid values', () => {
    expect(validateTicket(valid)).toEqual({})
  })

  it.each([
    ['', 'Enter at least 5 characters.'],
    ['abcd', 'Enter at least 5 characters.'],
    ['  abcd  ', 'Enter at least 5 characters.'],
    ['a'.repeat(81), 'Use 80 characters or fewer.'],
  ])('rejects the subject %j', (subject, message) => {
    expect(validateTicket({ ...valid, subject })).toEqual({ subject: message })
  })

  it.each(['abcde', 'a'.repeat(80), `  ${'a'.repeat(80)}  `])(
    'accepts the boundary subject %j',
    (subject) => {
      expect(validateTicket({ ...valid, subject })).toEqual({})
    },
  )

  it.each(['', 'plain', 'a@b', '@example.com', 'a b@example.com', 'a@@example.com'])(
    'rejects the email %j',
    (email) => {
      expect(validateTicket({ ...valid, email })).toEqual({
        email: 'Enter a valid email address.',
      })
    },
  )

  it('ignores whitespace around the email', () => {
    expect(validateTicket({ ...valid, email: '  a@example.com ' })).toEqual({})
  })

  it('reports both errors together', () => {
    expect(Object.keys(validateTicket({ ...valid, subject: '', email: '' }))).toEqual([
      'subject',
      'email',
    ])
  })
})
