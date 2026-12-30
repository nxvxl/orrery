/**
 * Money is stored as integer minor units, so every client must agree on how
 * many decimals a currency has. This table is fixed on purpose: `Intl` answers
 * differently between engines and ICU versions, which would rescale amounts.
 *
 * The values follow CLDR, which differs from ISO 4217 for some currencies (IDR
 * and HUF have no decimals here). Never change an entry without migrating the
 * stored amounts in that currency.
 */
const ZERO_DECIMALS = new Set(
  (
    'AFN ALL BIF CLP COP DJF GNF HUF IDR IQD IRR ISK JPY KMF KPW KRW LAK LBP MGA MMK ' +
    'PKR PYG RWF SLL SOS SYP UGX VND VUV XAF XOF XPF YER'
  ).split(' '),
)
const THREE_DECIMALS = new Set(['BHD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND'])

export function currencyDigits(currency: string): number {
  if (ZERO_DECIMALS.has(currency)) return 0
  if (THREE_DECIMALS.has(currency)) return 3
  return 2
}

export function formatAmountInput(minor: number, currency: string): string {
  const digits = currencyDigits(currency)
  return (minor / 10 ** digits).toFixed(digits)
}

export function parseAmount(
  raw: string,
  currency: string,
  options: { allowNegative?: boolean; allowZero?: boolean } = {},
): { ok: true; minor: number } | { ok: false; error: string } {
  const cleaned = raw.trim().replace(/,/g, '').replace(/\s+/g, '')
  if (!cleaned) return { ok: false, error: 'Enter an amount.' }

  const digits = currencyDigits(currency)
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(cleaned)
  if (!match) return { ok: false, error: 'Use digits only, like 1250 or 1250.50.' }

  const negative = match[1] === '-'
  if (negative && !options.allowNegative) {
    return { ok: false, error: 'Amount must be greater than zero.' }
  }

  const whole = match[2]
  const fraction = match[3] ?? ''
  if (fraction.length > digits) {
    return {
      ok: false,
      error:
        digits === 0
          ? `${currency} amounts don't use decimal places.`
          : `${currency} amounts can have at most ${digits} decimal places.`,
    }
  }

  const minor = Number(whole + fraction.padEnd(digits, '0'))
  if (!Number.isSafeInteger(minor)) return { ok: false, error: 'That amount is too large to record.' }
  if (minor === 0 && !options.allowZero) {
    return { ok: false, error: 'Amount must be greater than zero.' }
  }

  return { ok: true, minor: negative ? -minor : minor }
}
