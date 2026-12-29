import { describe, expect, it } from 'vitest'
import type { DailyFlowEntry, ExpenseCategoryTotal } from '@orrery/api-client'
import {
  axisTicks,
  busiestDayIndex,
  dailyFlowMax,
  foldExpenseCategories,
  hasDailyActivity,
  niceCeiling,
  sqrtBarPercent,
} from './chart-data'

function category(id: string, name: string, amount: number): ExpenseCategoryTotal {
  return { category_id: id, category_name: name, amount_minor: amount }
}

describe('foldExpenseCategories', () => {
  it('returns an empty list when there are no positive expenses', () => {
    expect(foldExpenseCategories([])).toEqual([])
    expect(foldExpenseCategories([category('a', 'Zero', 0)])).toEqual([])
  })

  it('sorts by amount and shares sum to one without folding a short list', () => {
    const slices = foldExpenseCategories([
      category('b', 'Rent', 700),
      category('a', 'Coffee', 300),
    ])
    expect(slices.map((slice) => slice.label)).toEqual(['Rent', 'Coffee'])
    expect(slices.map((slice) => slice.amountMinor)).toEqual([700, 300])
    expect(slices[0].share).toBeCloseTo(0.7)
    expect(slices[1].share).toBeCloseTo(0.3)
    expect(slices.some((slice) => slice.isOther)).toBe(false)
    expect(new Set(slices.map((slice) => slice.color)).size).toBe(2)
  })

  it('folds categories past the limit into a neutral Other slice', () => {
    const entries = Array.from({ length: 8 }, (_, index) =>
      category(`id-${index}`, `Category ${index}`, 100 - index * 10),
    )
    const slices = foldExpenseCategories(entries, 5)
    expect(slices).toHaveLength(6)
    expect(slices.slice(0, 5).map((slice) => slice.amountMinor)).toEqual([100, 90, 80, 70, 60])
    const other = slices[5]
    expect(other.isOther).toBe(true)
    expect(other.label).toBe('Other')
    expect(other.categoryCount).toBe(3)
    expect(other.amountMinor).toBe(120)
    expect(other.color).toBe('#8C867B')
    const shareSum = slices.reduce((sum, slice) => sum + slice.share, 0)
    expect(shareSum).toBeCloseTo(1)
    expect(slices.reduce((sum, slice) => sum + slice.amountMinor, 0)).toBe(
      entries.reduce((sum, entry) => sum + entry.amount_minor, 0),
    )
  })

  it('treats exactly limit categories as no Other slice', () => {
    const entries = Array.from({ length: 5 }, (_, index) =>
      category(`id-${index}`, `Category ${index}`, 50 + index),
    )
    expect(foldExpenseCategories(entries, 5)).toHaveLength(5)
  })
})

describe('daily flow helpers', () => {
  const flow: DailyFlowEntry[] = [
    { date: '2026-12-01', income_minor: 0, expense_minor: 0 },
    { date: '2026-12-02', income_minor: 500, expense_minor: 100 },
    { date: '2026-12-03', income_minor: 0, expense_minor: 900 },
  ]

  it('finds the max, busiest day, and activity flag', () => {
    expect(dailyFlowMax(flow)).toBe(900)
    expect(busiestDayIndex(flow)).toBe(2)
    expect(hasDailyActivity(flow)).toBe(true)
    expect(hasDailyActivity(flow.map((day) => ({ ...day, income_minor: 0, expense_minor: 0 })))).toBe(false)
  })

  it('defaults to the first day when the month is empty', () => {
    const empty = flow.map((day) => ({ ...day, income_minor: 0, expense_minor: 0 }))
    expect(busiestDayIndex(empty)).toBe(0)
  })
})

describe('axis helpers', () => {
  it('rounds up to readable ceilings', () => {
    expect(niceCeiling(0)).toBe(1)
    expect(niceCeiling(1)).toBe(1)
    expect(niceCeiling(4200)).toBe(5000)
    expect(niceCeiling(250000)).toBe(250000)
    expect(niceCeiling(950000)).toBe(1000000)
  })

  it('produces a top tick and sqrt-scale mid tick', () => {
    expect(axisTicks(4200)).toEqual({ top: 5000, mid: 1250 })
    expect(axisTicks(1)).toEqual({ top: 1, mid: 0 })
  })

  it('maps values onto a square-root height scale', () => {
    expect(sqrtBarPercent(0, 5000)).toBe(0)
    expect(sqrtBarPercent(5000, 5000)).toBe(100)
    expect(sqrtBarPercent(1250, 5000)).toBeCloseTo(50)
    expect(sqrtBarPercent(500, 5000)).toBeCloseTo(31.622, 2)
    expect(sqrtBarPercent(6000, 5000)).toBe(100)
  })
})
