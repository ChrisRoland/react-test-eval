import { describe, expect, it } from 'vitest'
import { validateTicket } from './validateTicket'

const valid = { subject: 'Printer offline', email: 'ada@example.com', priority: 'normal' } as const

describe('validateTicket', () => {
  it('returns no errors for valid values', () => {
    expect(validateTicket(valid)).toEqual({})
  })

  it.each([
    ['', 'Enter at least 5 characters.'],
    ['abcd', 'Enter at least 5 characters.'],
    ['  abcd  ', 'Enter at least 5 characters.'],
    ['abcde', undefined],
    ['a'.repeat(80), undefined],
    [`  ${'a'.repeat(80)}  `, undefined],
    ['a'.repeat(81), 'Use 80 characters or fewer.'],
  ])('validates the subject %j', (subject, message) => {
    expect(validateTicket({ ...valid, subject }).subject).toBe(message)
  })

  it.each(['', 'ada', 'ada@', '@example.com', 'ada@example', 'a da@example.com', 'a@b@example.com'])(
    'rejects the email %j',
    (email) => {
      expect(validateTicket({ ...valid, email }).email).toBe('Enter a valid email address.')
    },
  )

  it('ignores whitespace around the email', () => {
    expect(validateTicket({ ...valid, email: '  ada@example.com  ' })).toEqual({})
  })

  it('reports both errors at once', () => {
    expect(validateTicket({ ...valid, subject: '', email: '' })).toEqual({
      subject: 'Enter at least 5 characters.',
      email: 'Enter a valid email address.',
    })
  })
})
