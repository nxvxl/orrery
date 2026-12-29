import { useMemo, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Svg, { Circle, G } from 'react-native-svg'
import type { ExpenseCategoryTotal } from '@orrery/api-client'
import { Panel } from '@/components/ui'
import {
  formatMoney,
  formatPercent,
  monthLabel,
} from '@/lib/format'
import { colors, fonts, radius, spacing } from '@/theme/tokens'
import { foldExpenseCategories } from './chart-data'

const DONUT_SIZE = 168
const RADIUS = 67
const STROKE = 24
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

export function ExpenseCategoryPanel({
  categories,
  currency,
  month,
}: {
  categories: ExpenseCategoryTotal[]
  currency: string
  month: string
}) {
  const slices = useMemo(() => foldExpenseCategories(categories), [categories])
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const activeSlice = slices.find((slice) => slice.key === selectedKey) ?? null
  const total = slices.reduce((sum, slice) => sum + slice.amountMinor, 0)

  const toggleSlice = (key: string) => {
    setSelectedKey((current) => (current === key ? null : key))
  }

  const gap = slices.length > 1 ? 3 : 0
  const segments = slices.map((slice, index) => {
    const offsetShare = slices
      .slice(0, index)
      .reduce((sum, earlier) => sum + earlier.share, 0)
    const length = slice.share * CIRCUMFERENCE
    const dash = Math.max(length - gap, 0)
    return { ...slice, dash, dashOffset: -offsetShare * CIRCUMFERENCE }
  })

  const summary = slices
    .map((slice) => `${slice.label} ${formatPercent(slice.share * 100)}`)
    .join(', ')

  return (
    <Panel style={styles.panel}>
      <View style={styles.panelHead}>
        <View style={styles.headText}>
          <Text style={styles.panelTitle}>Expense categories</Text>
          <Text style={styles.micro}>WHERE IT WENT · {monthLabel(month).toUpperCase()}</Text>
        </View>
      </View>

      {slices.length === 0 ? (
        <View style={styles.emptyBlock}>
          <Text style={styles.emptyTitle}>No expenses recorded in {monthLabel(month)}</Text>
          <Text style={styles.emptyCopy}>
            Expense categories appear here once you record spending in this month.
          </Text>
        </View>
      ) : (
        <View style={styles.body}>
          <View
            style={styles.donutWrap}
            accessible
            accessibilityRole="image"
            accessibilityLabel={`Expense distribution by category for ${monthLabel(
              month,
            )}. Total ${formatMoney(total, currency)}. ${summary}.`}
          >
            <Svg width={DONUT_SIZE} height={DONUT_SIZE} viewBox="0 0 200 200" fill="none">
              <Circle
                cx="100"
                cy="100"
                r={RADIUS}
                fill="none"
                stroke={colors.surfaceMuted}
                strokeWidth={STROKE}
              />
              <G transform="rotate(-90 100 100)">
                {segments.map((segment) => {
                  const isActive = activeSlice?.key === segment.key
                  return (
                    <Circle
                      key={segment.key}
                      cx="100"
                      cy="100"
                      r={RADIUS}
                      fill="none"
                      stroke={segment.color}
                      strokeWidth={isActive ? STROKE + 5 : STROKE}
                      strokeDasharray={[segment.dash, CIRCUMFERENCE - segment.dash]}
                      strokeDashoffset={segment.dashOffset}
                      opacity={activeSlice && !isActive ? 0.4 : 1}
                      onPress={() => toggleSlice(segment.key)}
                    />
                  )
                })}
              </G>
            </Svg>

            <View pointerEvents="none" style={styles.center}>
              {activeSlice ? (
                <>
                  <Text style={styles.centerFigure} numberOfLines={1}>
                    {formatPercent(activeSlice.share * 100)}
                  </Text>
                  <Text style={styles.centerLabel} numberOfLines={1}>
                    {activeSlice.label.toUpperCase()}
                  </Text>
                </>
              ) : (
                <>
                  <Text style={styles.centerLabel}>EXPENSES</Text>
                  <Text
                    style={styles.centerTotal}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.6}
                  >
                    {formatMoney(total, currency)}
                  </Text>
                </>
              )}
            </View>
          </View>

          <View style={styles.legendList}>
            {slices.map((slice) => {
              const isActive = activeSlice?.key === slice.key
              const label = slice.isOther ? `Other (${slice.categoryCount})` : slice.label
              return (
                <Pressable
                  key={slice.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isActive }}
                  accessibilityLabel={`${slice.label}: ${formatMoney(
                    slice.amountMinor,
                    currency,
                  )}, ${formatPercent(slice.share * 100)} of expenses`}
                  onPress={() => toggleSlice(slice.key)}
                  style={({ pressed }) => [
                    styles.legendRow,
                    isActive && styles.legendRowActive,
                    pressed && styles.legendRowPressed,
                  ]}
                >
                  <View
                    style={[styles.legendSq, { backgroundColor: slice.color }]}
                    aria-hidden
                  />
                  <Text style={styles.legendName} numberOfLines={1}>
                    {label}
                  </Text>
                  <View style={styles.legendValues}>
                    <Text style={styles.legendAmount}>
                      {formatMoney(slice.amountMinor, currency)}
                    </Text>
                    <Text style={styles.legendPct}>{formatPercent(slice.share * 100)}</Text>
                  </View>
                </Pressable>
              )
            })}
          </View>
        </View>
      )}
    </Panel>
  )
}

const styles = StyleSheet.create({
  panel: {
    padding: 0,
    overflow: 'hidden',
  },
  panelHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  headText: {
    flex: 1,
    minWidth: 0,
  },
  panelTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 14,
    letterSpacing: -0.35,
    color: colors.ink,
  },
  micro: {
    marginTop: 2,
    fontFamily: fonts.sansBold,
    fontSize: 8.5,
    letterSpacing: 1.1,
    color: colors.inkFaint,
  },
  emptyBlock: {
    margin: 12,
    padding: 14,
    borderRadius: radius.control,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.lineStrong,
    backgroundColor: colors.surfaceSoft,
    gap: 4,
  },
  emptyTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 12.5,
    color: colors.ink,
  },
  emptyCopy: {
    fontFamily: fonts.sans,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.inkSoft,
  },
  body: {
    paddingHorizontal: 13,
    paddingTop: 14,
    paddingBottom: 10,
    gap: 10,
  },
  donutWrap: {
    alignSelf: 'center',
    width: DONUT_SIZE,
    height: DONUT_SIZE,
  },
  center: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  centerFigure: {
    fontFamily: fonts.figureSemiBold,
    fontSize: 21,
    lineHeight: 22,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  centerLabel: {
    marginTop: 2,
    fontFamily: fonts.sansBold,
    fontSize: 8,
    letterSpacing: 0.9,
    color: colors.inkFaint,
    textAlign: 'center',
  },
  centerTotal: {
    marginTop: 2,
    fontFamily: fonts.figureSemiBold,
    fontSize: 16,
    lineHeight: 18,
    letterSpacing: -0.4,
    color: colors.ink,
  },
  legendList: {
    gap: 1,
  },
  legendRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderRadius: radius.control,
  },
  legendRowActive: {
    backgroundColor: colors.surfaceSoft,
  },
  legendRowPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  legendSq: {
    width: 9,
    height: 9,
    borderRadius: 1,
    marginRight: 1,
  },
  legendName: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.sansBold,
    fontSize: 12,
    letterSpacing: -0.15,
    color: colors.ink,
  },
  legendValues: {
    alignItems: 'flex-end',
  },
  legendAmount: {
    fontFamily: fonts.sansBold,
    fontSize: 11.5,
    color: colors.ink,
  },
  legendPct: {
    marginTop: 1,
    fontFamily: fonts.sans,
    fontSize: 9.5,
    color: colors.inkSoft,
  },
})
