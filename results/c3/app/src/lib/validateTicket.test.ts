import { describe, expect, it } from 'vitest'
import { validateTicket } from './validateTicket'

const check = (subject: string, email = 'sam@example.com') =>
  validateTicket({ subject, email, priority: 'normal' })

describe('validateTicket', () => {
  it.each([5, 80])('accepts a subject of %i characters', (length) => {
    expect(check('x'.repeat(length))).toEqual({})
  })

  it.each(['', '     ', 'abcd', '  abcd  '])('rejects the short subject %j', (subject) => {
    expect(check(subject).subject).toBe('Enter at least 5 characters.')
  })

  it('rejects a subject of 81 characters', () => {
    expect(check('x'.repeat(81)).subject).toBe('Use 80 characters or fewer.')
  })

  it('ignores surrounding spaces when measuring and checking', () => {
    expect(check(`  ${'x'.repeat(80)}  `, '  sam@example.com  ')).toEqual({})
  })

  it.each(['', 'sam', 'sam@', '@example.com', 'sam@example', 'sam @example.com', 'a@b@c.com'])(
    'rejects the email %j',
    (email) => {
      expect(check('Valid subject', email).email).toBe('Enter a valid email address.')
    },
  )

  it('reports both problems together', () => {
    expect(Object.keys(check('', ''))).toEqual(['subject', 'email'])
  })

  // BUG: length counts UTF-16 units, so three emoji count as six characters.
  it.fails('counts an emoji as one character', () => {
    expect(check('🔥🔥🔥').subject).toBe('Enter at least 5 characters.')
  })
})
