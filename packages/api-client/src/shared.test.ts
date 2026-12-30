import { describe, expect, it } from 'vitest'
import { currentMonthKey, monthRange, todayInTimeZone } from './dates'
import { newIdempotencyKey } from './idempotency'
import { currencyDigits, formatAmountInput, parseAmount } from './money'

describe('parseAmount', () => {
  it.each([
    ['1,250.5', 'USD', 125050],
    ['0.01', 'USD', 1],
    ['19.99', 'USD', 1999],
    ['150000', 'IDR', 150000],
    ['500', 'JPY', 500],
    ['1.234', 'KWD', 1234],
  ])('reads %s %s', (raw, currency, minor) => {
    expect(parseAmount(raw, currency)).toEqual({ ok: true, minor })
  })

  it.each([
    ['', 'USD'],
    ['abc', 'USD'],
    ['1.005', 'USD'],
    ['1.5', 'IDR'],
    ['0', 'USD'],
    ['-5', 'USD'],
    ['99999999999999999', 'USD'],
  ])('rejects %j %s', (raw, currency) => {
    expect(parseAmount(raw, currency).ok).toBe(false)
  })

  it('allows zero and negative opening balances when asked', () => {
    const options = { allowNegative: true, allowZero: true }
    expect(parseAmount('-12.30', 'USD', options)).toEqual({ ok: true, minor: -1230 })
    expect(parseAmount('0', 'USD', options)).toEqual({ ok: true, minor: 0 })
  })

  it('round-trips through the input format', () => {
    for (const currency of ['USD', 'IDR', 'KWD']) {
      expect(parseAmount(formatAmountInput(123456, currency), currency)).toEqual({ ok: true, minor: 123456 })
    }
  })

  it('keeps fixed decimals regardless of the device locale data', () => {
    expect(['USD', 'IDR', 'JPY', 'KWD'].map(currencyDigits)).toEqual([2, 0, 0, 3])
  })
})

describe('space dates', () => {
  const nearMidnight = new Date('2026-12-31T20:00:00Z')

  it('uses the space timezone rather than the device', () => {
    expect(todayInTimeZone('Asia/Jakarta', nearMidnight)).toBe('2027-01-01')
    expect(todayInTimeZone('America/New_York', nearMidnight)).toBe('2026-12-31')
    expect(currentMonthKey('Asia/Jakarta', nearMidnight)).toBe('2027-01')
  })

  it('gives the full month range', () => {
    expect(monthRange('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  })

  it.each(['all', '2028-13', '2028'])('does not invent a range for %j', (key) => {
    expect(monthRange(key)).toEqual({ from: `${key}-01`, to: `${key}-01` })
  })
})

describe('newIdempotencyKey', () => {
  it('matches the format the API accepts and does not repeat', () => {
    const key = newIdempotencyKey()
    expect(key).toMatch(/^[!-~]{8,128}$/)
    expect(newIdempotencyKey()).not.toBe(key)
  })
})
