import { useState } from 'react'
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import type { DailyFlowEntry } from '@orrery/api-client'
import { Panel } from '@/components/ui'
import {
  formatDate,
  formatMoney,
  formatSignedMoney,
  monthLabel,
} from '@/lib/format'
import { colors, fonts, radius, spacing } from '@/theme/tokens'
import {
  axisTicks,
  busiestDayIndex,
  dailyFlowMax,
  dayNumberOf,
  hasDailyActivity,
  sqrtBarPercent,
} from './chart-data'

const PLOT_HEIGHT = 150
const DAY_WIDTH = 32

export function DailyFlowPanel({
  flow,
  currency,
  month,
}: {
  flow: DailyFlowEntry[]
  currency: string
  month: string
}) {
  const hasActivity = hasDailyActivity(flow)

  return (
    <Panel style={styles.panel}>
      <View style={styles.panelHead}>
        <View style={styles.headText}>
          <Text style={styles.panelTitle}>Daily cash flow</Text>
          <Text style={styles.micro}>DAY BY DAY · {monthLabel(month).toUpperCase()}</Text>
        </View>
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendSq, { backgroundColor: colors.incomeFill }]} />
            <Text style={styles.legendLabel}>Income</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendSq, { backgroundColor: colors.expenseFill }]} />
            <Text style={styles.legendLabel}>Expenses</Text>
          </View>
        </View>
      </View>

      {!hasActivity ? (
        <View style={styles.emptyBlock}>
          <Text style={styles.emptyTitle}>
            No income or expenses recorded in {monthLabel(month)}
          </Text>
          <Text style={styles.emptyCopy}>
            Record an entry in this month to see its daily rhythm. Transfers are excluded.
          </Text>
        </View>
      ) : (
        <DailyFlowChart flow={flow} currency={currency} />
      )}
    </Panel>
  )
}

function DailyFlowChart({
  flow,
  currency,
}: {
  flow: DailyFlowEntry[]
  currency: string
}) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const defaultIndex = busiestDayIndex(flow)
  const selectedIndex = selectedDate ? flow.findIndex((day) => day.date === selectedDate) : -1
  const activeIndex = selectedIndex >= 0 ? selectedIndex : defaultIndex
  const activeDay = flow[activeIndex] ?? flow[0]
  if (!activeDay) return null

  const maxMinor = dailyFlowMax(flow)
  const ticks = axisTicks(maxMinor)
  const barHeight = (value: number) => {
    if (value <= 0) return 0
    return Math.min(Math.max(sqrtBarPercent(value, ticks.top), 2), 100)
  }
  const plotWidth = flow.length * DAY_WIDTH

  return (
    <View style={styles.body}>
      <View style={styles.readout} accessibilityLiveRegion="polite">
        <Text style={styles.readoutDate}>{formatDate(activeDay.date, 'medium')}</Text>
        <View style={styles.dayStats}>
          <View style={[styles.dayStat, styles.dayStatDivider]}>
            <Text style={styles.dayStatLabel}>INCOME</Text>
            <Text
              style={[styles.dayStatValue, { color: colors.income }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.65}
            >
              {formatSignedMoney(activeDay.income_minor, currency, 'plus')}
            </Text>
          </View>
          <View style={[styles.dayStat, styles.dayStatDivider]}>
            <Text style={styles.dayStatLabel}>EXPENSES</Text>
            <Text
              style={[styles.dayStatValue, { color: colors.expense }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.65}
            >
              {formatSignedMoney(activeDay.expense_minor, currency, 'minus')}
            </Text>
          </View>
          <View style={styles.dayStat}>
            <Text style={styles.dayStatLabel}>NET</Text>
            <Text
              style={[
                styles.dayStatValue,
                {
                  color:
                    activeDay.income_minor - activeDay.expense_minor < 0
                      ? colors.expense
                      : activeDay.income_minor - activeDay.expense_minor > 0
                        ? colors.income
                        : colors.ink,
                },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.65}
            >
              {formatSignedMoney(
                activeDay.income_minor - activeDay.expense_minor,
                currency,
                activeDay.income_minor - activeDay.expense_minor < 0
                  ? 'minus'
                  : activeDay.income_minor - activeDay.expense_minor > 0
                    ? 'plus'
                    : 'none',
              )}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.chartRow}>
        <View style={styles.yAxis}>
          <Text style={styles.axisLabel} numberOfLines={1}>
            {formatMoney(ticks.top, currency)}
          </Text>
          <Text style={styles.axisLabel} numberOfLines={1}>
            {ticks.mid > 0 ? formatMoney(ticks.mid, currency) : ''}
          </Text>
          <Text style={styles.axisLabelZero}>0</Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.plotScroll}
          contentContainerStyle={{ width: plotWidth }}
        >
          <View style={{ height: PLOT_HEIGHT }}>
            <View pointerEvents="none" style={[styles.gridLine, { top: 0 }]} />
            <View pointerEvents="none" style={[styles.gridLine, styles.gridLineMid]} />
            <View pointerEvents="none" style={[styles.gridLine, { bottom: 0 }]} />

            <View style={styles.barsRow}>
              {flow.map((day, index) => {
                const isActive = index === activeIndex
                return (
                  <Pressable
                    key={day.date}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                    accessibilityLabel={`${formatDate(day.date, 'long')}: income ${formatMoney(
                      day.income_minor,
                      currency,
                    )}, expenses ${formatMoney(day.expense_minor, currency)}`}
                    onPress={() => setSelectedDate(day.date)}
                    style={[styles.dayColumn, isActive && styles.dayColumnActive]}
                  >
                    <View pointerEvents="none" style={styles.bars}>
                      <View
                        style={[
                          styles.bar,
                          { height: `${barHeight(day.income_minor)}%`, backgroundColor: colors.incomeFill },
                        ]}
                      />
                      <View
                        style={[
                          styles.bar,
                          { height: `${barHeight(day.expense_minor)}%`, backgroundColor: colors.expenseFill },
                        ]}
                      />
                    </View>
                  </Pressable>
                )
              })}
            </View>
          </View>

          <View style={styles.dayLabelsRow}>
            {flow.map((day) => {
              const number = dayNumberOf(day.date)
              const showLabel = number === 1 || number % 5 === 0
              return (
                <Text key={day.date} style={styles.dayLabel}>
                  {showLabel ? number : ''}
                </Text>
              )
            })}
          </View>
        </ScrollView>
      </View>
    </View>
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
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendSq: {
    width: 7,
    height: 7,
    borderRadius: 1,
  },
  legendLabel: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 9.5,
    color: colors.inkSoft,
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
    paddingTop: 11,
    paddingBottom: 12,
  },
  readout: {
    marginBottom: 11,
  },
  readoutDate: {
    fontFamily: fonts.sansBold,
    fontSize: 12,
    color: colors.ink,
  },
  dayStats: {
    marginTop: 7,
    flexDirection: 'row',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceSoft,
    overflow: 'hidden',
  },
  dayStat: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  dayStatDivider: {
    borderRightWidth: 1,
    borderRightColor: colors.line,
  },
  dayStatLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 8,
    letterSpacing: 1,
    color: colors.inkFaint,
  },
  dayStatValue: {
    marginTop: 3,
    fontFamily: fonts.sansBold,
    fontSize: 11.5,
    letterSpacing: -0.2,
  },
  chartRow: {
    flexDirection: 'row',
    gap: 6,
  },
  yAxis: {
    width: 54,
    height: PLOT_HEIGHT,
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  axisLabel: {
    fontFamily: fonts.sans,
    fontSize: 8,
    lineHeight: 10,
    color: colors.inkFaint,
  },
  axisLabelZero: {
    fontFamily: fonts.sans,
    fontSize: 8,
    lineHeight: 10,
    color: colors.inkFaint,
    marginTop: -5,
  },
  plotScroll: {
    flex: 1,
  },
  gridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: colors.line,
  },
  gridLineMid: {
    top: '50%',
    opacity: 0.7,
  },
  barsRow: {
    flexDirection: 'row',
    height: PLOT_HEIGHT,
    alignItems: 'flex-end',
  },
  dayColumn: {
    width: DAY_WIDTH,
    height: '100%',
    justifyContent: 'flex-end',
    borderRadius: 2,
  },
  dayColumnActive: {
    backgroundColor: colors.surfaceSoft,
  },
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 2,
    height: '100%',
    paddingHorizontal: 4,
  },
  bar: {
    flex: 1,
    maxWidth: 8,
    borderTopLeftRadius: 1,
    borderTopRightRadius: 1,
  },
  dayLabelsRow: {
    flexDirection: 'row',
    marginTop: 4,
  },
  dayLabel: {
    width: DAY_WIDTH,
    textAlign: 'center',
    fontFamily: fonts.sans,
    fontSize: 8.5,
    color: colors.inkFaint,
  },
})
