import { describe, expect, it } from 'vitest'
import { parseIdleCompactMinTokens } from './bot-set'

describe('parseIdleCompactMinTokens', () => {
  it('reads a positive integer and default', () => {
    expect(parseIdleCompactMinTokens(undefined)).toBeUndefined()
    expect(parseIdleCompactMinTokens('100000')).toBe(100_000)
    expect(parseIdleCompactMinTokens('1')).toBe(1)
    expect(parseIdleCompactMinTokens('default')).toBeNull()
    expect(parseIdleCompactMinTokens('DEFAULT')).toBeNull()
  })

  it('refuses zero, negatives, fractions and non-numbers', () => {
    for (const bad of ['0', '-100', '1.5', 'abc', '100k', '']) {
      expect(() => parseIdleCompactMinTokens(bad)).toThrow(/positive integer/)
    }
  })
})
