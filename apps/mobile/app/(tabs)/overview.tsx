import { useState } from 'react'
import { useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useQuery } from '@tanstack/react-query'
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react-native'
import { ApiError, type Transaction } from '@orrery/api-client'
import { AppHeader } from '@/components/AppHeader'
import { FloatingAddButton } from '@/components/FloatingAddButton'
import { NetWorthDial } from '@/components/NetWorthDial'
import { PaperBackground } from '@/components/PaperBackground'
import { ReadOnlyBanner } from '@/components/ReadOnlyBanner'
import { Button, PageTitle, Panel, sharedStyles } from '@/components/ui'
import { api } from '@/lib/api'
import {
  currentMonthKey,
  formatMoney,
  formatPercent,
  formatSignedMoney,
  monthLabel,
  shiftMonth,
} from '@/lib/format'
import { useSession } from '@/session/session-context'
import { DailyFlowPanel } from '@/features/overview/DailyFlowPanel'
import { ExpenseCategoryPanel } from '@/features/overview/ExpenseCategoryPanel'
import { assetClassTones, colors, fonts, radius, spacing } from '@/theme/tokens'

function transactionTitle(tx: Transaction): string {
  if (tx.note) return tx.note
  if (tx.type === 'transfer') return 'Transfer'
  return tx.type === 'income' ? 'Income' : 'Expense'
}

function transactionSign(tx: Transaction): 'plus' | 'minus' | 'none' {
  if (tx.type === 'income') return 'plus'
  if (tx.type === 'expense') return 'minus'
  return 'none'
}

function TxGlyph({ type }: { type: Transaction['type'] }) {
  const palette =
    type === 'income'
      ? { ink: colors.income, tint: colors.incomeSoft }
      : type === 'expense'
        ? { ink: colors.expense, tint: colors.expenseSoft }
        : { ink: colors.transfer, tint: colors.transferSoft }
  const Icon = type === 'income' ? ArrowDownLeft : type === 'expense' ? ArrowUpRight : ArrowLeftRight
  return (
    <View style={[styles.txGlyph, { backgroundColor: palette.tint, borderColor: `${palette.ink}33` }]}>
      <Icon color={palette.ink} size={15} strokeWidth={1.9} />
    </View>
  )
}

export default function OverviewScreen() {
  const router = useRouter()
  const { activeSpace } = useSession()
  const currentMonth = currentMonthKey(activeSpace?.timezone)
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null)
  const month = selectedMonth ?? currentMonth
  const setMonth = (update: (value: string) => string) => setSelectedMonth(update(month))
  const spaceId = activeSpace?.id
  const currency = activeSpace?.base_currency ?? 'USD'
  const canEdit = activeSpace?.role !== 'viewer'

  const overviewQuery = useQuery({
    queryKey: ['overview', spaceId, month],
    enabled: Boolean(spaceId),
    queryFn: () => {
      if (!spaceId) throw new Error('No active space')
      return api.getOverview(spaceId, month)
    },
  })

  const overview = overviewQuery.data
  const loading = overviewQuery.isLoading

  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StatusBar style="light" />
      <AppHeader />
      <ScrollView
        contentContainerStyle={sharedStyles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={overviewQuery.isRefetching}
            onRefresh={() => void overviewQuery.refetch()}
            tintColor={colors.ink}
          />
        }
      >
        <PageTitle
          title="Overview"
          subtitle={`${activeSpace?.name ?? 'Space'} · ${currency} · ${monthLabel(month)}`}
        />
        {!canEdit ? <ReadOnlyBanner /> : null}

        {loading ? (
          <Panel style={styles.loadingPanel}>
            <ActivityIndicator color={colors.ink} />
            <Text style={sharedStyles.mutedText}>Loading your ledger…</Text>
          </Panel>
        ) : overviewQuery.isError || !overview ? (
          <Panel style={styles.errorPanel}>
            <Text style={styles.errorTitle}>Couldn't load this overview</Text>
            <Text style={sharedStyles.mutedText}>
              {overviewQuery.error instanceof ApiError
                ? overviewQuery.error.message
                : 'Orrery could not reach the server. Check your connection and try again.'}
            </Text>
            <Button
              title="Try again"
              variant="secondary"
              onPress={() => void overviewQuery.refetch()}
              style={{ marginTop: 10 }}
            />
          </Panel>
        ) : !overview.has_accounts && !overview.has_transactions && !overview.has_assets ? (
          <EmptyOverview canEdit={canEdit} onAddAccount={() => router.push('/accounts')} />
        ) : (
          <View style={styles.stack}>
            <Panel dark style={styles.netWorth}>
              <View style={styles.darkTop}>
                <Text style={styles.darkMicro}>NET WORTH</Text>
                <View style={styles.darkChip}>
                  <Text style={styles.darkChipText}>
                    {(activeSpace?.name ?? 'SPACE').toUpperCase()} · {currency}
                  </Text>
                </View>
              </View>

              <View style={styles.nwMain}>
                <View style={styles.nwFigureWrap}>
                  <Text
                    style={styles.nwFigure}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.65}
                  >
                    {formatMoney(overview.net_worth.total_minor, currency)}
                  </Text>
                  <View style={styles.nwSplit}>
                    <View style={styles.nwSplitCell}>
                      <View style={styles.legendRow}>
                        <View style={[styles.sq, { backgroundColor: colors.accountsBright }]} />
                        <Text style={styles.legendText}>Accounts</Text>
                      </View>
                      <Text
                        style={[styles.nwSplitAmount, { color: colors.accountsBright }]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.75}
                      >
                        {formatMoney(overview.net_worth.accounts_total_minor, currency)}
                      </Text>
                    </View>
                    <View style={[styles.nwSplitCell, styles.nwSplitCellRight]}>
                      <View style={styles.legendRow}>
                        <View style={[styles.sq, { backgroundColor: colors.assetsBright }]} />
                        <Text style={styles.legendText}>Assets</Text>
                      </View>
                      <Text
                        style={[styles.nwSplitAmount, { color: colors.assetsBright }]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.75}
                      >
                        {formatMoney(overview.net_worth.assets_total_minor, currency)}
                      </Text>
                    </View>
                  </View>
                </View>
                <NetWorthDial
                  accountsTotal={overview.net_worth.accounts_total_minor}
                  assetsTotal={overview.net_worth.assets_total_minor}
                />
              </View>
            </Panel>

            <Panel style={styles.monthPanel}>
              <View style={styles.monthHead}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Previous month"
                  onPress={() => setMonth((value) => shiftMonth(value, -1))}
                  style={styles.monthArrow}
                >
                  <ChevronLeft color={colors.ink} size={17} />
                </Pressable>
                <View style={styles.monthMid}>
                  <Text style={styles.monthTitle}>{monthLabel(month)}</Text>
                  <Text style={styles.micro}>MONTH IN REVIEW</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Next month"
                  disabled={month >= currentMonth}
                  onPress={() => setMonth((value) => shiftMonth(value, 1))}
                  style={[styles.monthArrow, month >= currentMonth && styles.disabled]}
                >
                  <ChevronRight color={colors.ink} size={17} />
                </Pressable>
              </View>

              <View style={styles.monthBody}>
                <View style={styles.flowRow}>
                  <Text style={styles.flowLabel}>Income</Text>
                  <Text style={[styles.flowAmount, { color: colors.income }]}>
                    {formatSignedMoney(overview.summary.income_minor, currency, 'plus')}
                  </Text>
                </View>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        backgroundColor: colors.incomeFill,
                        width: overview.summary.income_minor > 0 ? '100%' : '0%',
                      },
                    ]}
                  />
                </View>

                <View style={styles.flowRow}>
                  <Text style={styles.flowLabel}>Expenses</Text>
                  <Text style={[styles.flowAmount, { color: colors.expense }]}>
                    {formatSignedMoney(overview.summary.expenses_minor, currency, 'minus')}
                  </Text>
                </View>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        backgroundColor: colors.expenseFill,
                        width: `${Math.min(
                          overview.summary.income_minor > 0
                            ? (overview.summary.expenses_minor / overview.summary.income_minor) * 100
                            : 0,
                          100,
                        )}%`,
                      },
                    ]}
                  />
                </View>

                <View style={styles.monthSplit}>
                  <View style={styles.monthSplitCell}>
                    <Text style={styles.micro}>NET SAVED</Text>
                    <Text
                      style={styles.monthFigure}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.7}
                    >
                      {formatSignedMoney(
                        overview.summary.net_savings_minor,
                        currency,
                        overview.summary.net_savings_minor < 0 ? 'minus' : 'plus',
                      )}
                    </Text>
                  </View>
                  <View style={styles.monthSplitCell}>
                    <Text style={styles.micro}>SAVINGS RATE</Text>
                    <Text style={styles.monthFigure}>
                      {overview.summary.savings_rate === null
                        ? 'Unavailable'
                        : formatPercent(overview.summary.savings_rate)}
                    </Text>
                  </View>
                </View>
              </View>
            </Panel>

            <DailyFlowPanel
              flow={overview.daily_flow ?? []}
              currency={currency}
              month={month}
            />

            <ExpenseCategoryPanel
              categories={overview.expense_by_category ?? []}
              currency={currency}
              month={month}
            />

            <Panel style={styles.listPanel}>
              <View style={styles.panelHead}>
                <Text style={styles.panelTitle}>Recent activity</Text>
                <Pressable onPress={() => router.push('/activity')}>
                  <Text style={styles.textLink}>All activity →</Text>
                </Pressable>
              </View>
              {overview.recent_transactions.length === 0 ? (
                <Text style={[sharedStyles.mutedText, styles.emptyListText]}>
                  {canEdit
                    ? 'No entries yet. Record income or an expense to start the ledger.'
                    : 'No entries yet in this space.'}
                </Text>
              ) : (
                overview.recent_transactions.map((tx, index) => (
                  <Pressable
                    key={tx.id}
                    accessibilityRole="button"
                    onPress={() => router.push(`/transaction/${tx.id}`)}
                    style={({ pressed }) => [
                      styles.txRow,
                      index > 0 && styles.rowDivider,
                      pressed && { backgroundColor: colors.surfaceSoft },
                    ]}
                  >
                    <TxGlyph type={tx.type} />
                    <View style={styles.txMain}>
                      <Text style={styles.txTitle} numberOfLines={1}>
                        {transactionTitle(tx)}
                      </Text>
                      <Text style={styles.txMeta} numberOfLines={1}>
                        {tx.type === 'transfer' ? 'Transfer' : tx.type === 'income' ? 'Income' : 'Expense'} ·{' '}
                        {tx.date}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.txAmount,
                        {
                          color:
                            tx.type === 'income'
                              ? colors.income
                              : tx.type === 'expense'
                                ? colors.expense
                                : colors.transfer,
                        },
                      ]}
                    >
                      {formatSignedMoney(tx.amount_minor, currency, transactionSign(tx))}
                    </Text>
                  </Pressable>
                ))
              )}
            </Panel>

            {overview.has_assets ? (
              <Panel style={styles.listPanel}>
                <View style={styles.panelHead}>
                  <View>
                    <Text style={styles.panelTitle}>Assets</Text>
                    <Text style={styles.micro}>PURCHASE PRICE</Text>
                  </View>
                  <Pressable onPress={() => router.push('/assets')}>
                    <Text style={styles.textLink}>All assets →</Text>
                  </Pressable>
                </View>
                <View style={styles.assetBody}>
                  <View style={styles.assetTotalRow}>
                    <View>
                      <Text style={styles.assetTotal}>
                        {formatMoney(overview.net_worth.assets_total_minor, currency)}
                      </Text>
                      <Text style={[sharedStyles.mutedText, { marginTop: 4 }]}>
                        Purchase price, not market value
                      </Text>
                    </View>
                  </View>

                  <AllocationBar
                    allocation={overview.asset_allocation}
                    total={overview.net_worth.assets_total_minor}
                  />
                </View>
              </Panel>
            ) : null}
          </View>
        )}
      </ScrollView>
      {canEdit ? <FloatingAddButton /> : null}
    </View>
  )
}

function AllocationBar({
  allocation,
  total,
}: {
  allocation: Array<{ class: string; value_minor: number }>
  total: number
}) {
  const visible = allocation.filter((item) => item.value_minor > 0)
  if (visible.length === 0 || total <= 0) return null

  return (
    <View style={{ marginTop: 12, gap: 9 }}>
      <View style={styles.allocBar}>
        {visible.map((item) => (
          <View
            key={item.class}
            style={{
              width: `${(item.value_minor / total) * 100}%`,
              backgroundColor: assetClassTones[item.class]?.fill ?? colors.inkFaint,
            }}
          />
        ))}
      </View>
      <View style={styles.allocLegend}>
        {visible.map((item) => (
          <View key={item.class} style={styles.allocLegendItem}>
            <View
              style={[
                styles.sq,
                { backgroundColor: assetClassTones[item.class]?.fill ?? colors.inkFaint },
              ]}
            />
            <Text style={styles.allocLegendName}>
              {assetClassTones[item.class]?.label ?? item.class}
            </Text>
            <Text style={styles.allocLegendPct}>
              {formatPercent((item.value_minor / total) * 100)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
}

function EmptyOverview({ onAddAccount, canEdit }: { onAddAccount: () => void; canEdit: boolean }) {
  return (
    <Panel dark style={styles.emptyHero}>
      <View style={styles.darkChip}>
        <Text style={styles.darkChipText}>A CLEAN LEDGER</Text>
      </View>
      <Text style={styles.emptyTitle}>A clean ledger,{'\n'}ready when you are.</Text>
      <Text style={styles.emptyCopy}>
        Add an account, record your first entry, then track what you own — all in this space.
        Nothing here is a fake zero.
      </Text>
      {canEdit ? (
        <Button title="Add your first account" variant="accent" onPress={onAddAccount} />
      ) : null}
      <View style={styles.steps}>
        {[
          ['1', 'Add an account', 'Bank, e-wallet, cash, card, or other.'],
          ['2', 'Record income or an expense', 'Pick a category and the account it touches.'],
          ['3', 'Add asset purchases', 'Track what you paid.'],
        ].map(([num, title, body], index) => (
          <View key={num} style={[styles.stepRow, index > 0 && styles.stepDivider]}>
            <View style={styles.stepNum}>
              <Text style={styles.stepNumText}>{num}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.stepTitle}>{title}</Text>
              <Text style={styles.stepBody}>{body}</Text>
            </View>
          </View>
        ))}
      </View>
    </Panel>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  stack: {
    gap: spacing.md,
  },
  loadingPanel: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 24,
  },
  errorPanel: {
    padding: 18,
    gap: 6,
  },
  errorTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 17,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  netWorth: {
    padding: 15,
  },
  darkTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  darkMicro: {
    fontFamily: fonts.sansBold,
    fontSize: 9,
    letterSpacing: 1.4,
    color: colors.onDarkMuted,
  },
  darkChip: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: radius.chip,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  darkChipText: {
    fontFamily: fonts.sansBold,
    fontSize: 8.5,
    letterSpacing: 0.8,
    color: 'rgba(255,255,255,0.86)',
  },
  nwMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 10,
  },
  nwFigureWrap: {
    flex: 1,
    minWidth: 0,
  },
  nwFigure: {
    fontFamily: fonts.figureSemiBold,
    fontSize: 35,
    lineHeight: 36,
    letterSpacing: -1.4,
    color: colors.signal,
  },
  nwSplit: {
    flexDirection: 'row',
    marginTop: 13,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  nwSplitCell: {
    flex: 1,
    paddingVertical: 8,
    paddingRight: 6,
    minWidth: 0,
  },
  nwSplitCellRight: {
    paddingLeft: 10,
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(255,255,255,0.1)',
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sq: {
    width: 6,
    height: 6,
    borderRadius: 1,
  },
  legendText: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 9.5,
    color: 'rgba(255,255,255,0.64)',
  },
  nwSplitAmount: {
    marginTop: 3,
    fontFamily: fonts.sansBold,
    fontSize: 13,
    letterSpacing: -0.2,
  },
  monthPanel: {
    padding: 0,
    overflow: 'hidden',
  },
  monthHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  monthArrow: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
  },
  disabled: {
    opacity: 0.35,
  },
  monthMid: {
    flex: 1,
    alignItems: 'center',
  },
  monthTitle: {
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
  monthBody: {
    paddingHorizontal: 13,
    paddingTop: 11,
    paddingBottom: 12,
  },
  flowRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
  },
  flowLabel: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 11,
    color: colors.inkSoft,
  },
  flowAmount: {
    fontFamily: fonts.sansBold,
    fontSize: 12,
  },
  barTrack: {
    height: 5,
    borderRadius: radius.bar,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
    marginTop: 4,
    marginBottom: 8,
  },
  barFill: {
    height: '100%',
    borderRadius: radius.bar,
  },
  monthSplit: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 11,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  monthSplitCell: {
    flex: 1,
    minWidth: 0,
  },
  monthFigure: {
    marginTop: 3,
    fontFamily: fonts.figureSemiBold,
    fontSize: 21,
    lineHeight: 23,
    letterSpacing: -0.7,
    color: colors.ink,
  },
  listPanel: {
    padding: 0,
    overflow: 'hidden',
  },
  panelHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  panelTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 14,
    letterSpacing: -0.35,
    color: colors.ink,
  },
  textLink: {
    fontFamily: fonts.sansBold,
    fontSize: 10.5,
    color: colors.carbon700,
    paddingVertical: 4,
  },
  emptyListText: {
    padding: 14,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 56,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(214, 214, 211, 0.75)',
  },
  txGlyph: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
  },
  txMain: {
    flex: 1,
    minWidth: 0,
  },
  txTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 12.5,
    letterSpacing: -0.15,
    color: colors.ink,
  },
  txMeta: {
    marginTop: 2,
    fontFamily: fonts.sans,
    fontSize: 10,
    color: colors.inkSoft,
  },
  txAmount: {
    fontFamily: fonts.sansBold,
    fontSize: 12.5,
  },
  assetBody: {
    padding: 13,
  },
  assetTotalRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  assetTotal: {
    fontFamily: fonts.figureSemiBold,
    fontSize: 27,
    lineHeight: 29,
    letterSpacing: -1,
    color: colors.ink,
  },
  allocBar: {
    flexDirection: 'row',
    height: 10,
    gap: 1,
    borderRadius: radius.bar,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
  },
  allocLegend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  allocLegendItem: {
    width: '47%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  allocLegendName: {
    flex: 1,
    fontFamily: fonts.sansSemiBold,
    fontSize: 10,
    color: colors.ink,
  },
  allocLegendPct: {
    fontFamily: fonts.sans,
    fontSize: 10,
    color: colors.inkSoft,
  },
  emptyHero: {
    gap: 0,
  },
  emptyTitle: {
    marginTop: 10,
    fontFamily: fonts.sansBold,
    fontSize: 25,
    lineHeight: 26,
    letterSpacing: -1.1,
    color: colors.signal,
  },
  emptyCopy: {
    marginTop: 9,
    marginBottom: 16,
    fontFamily: fonts.sans,
    fontSize: 11.5,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.64)',
  },
  steps: {
    marginTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  stepRow: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 10,
  },
  stepDivider: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  stepNum: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  stepNumText: {
    fontFamily: fonts.sansBold,
    fontSize: 9.5,
    color: 'rgba(255,255,255,0.82)',
  },
  stepTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 12,
    color: colors.signal,
  },
  stepBody: {
    marginTop: 2,
    fontFamily: fonts.sans,
    fontSize: 10,
    lineHeight: 14,
    color: 'rgba(255,255,255,0.55)',
  },
})
