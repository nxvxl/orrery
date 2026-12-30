import { useDeferredValue, useMemo, useState } from 'react'
import { useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import {
  ChevronLeft,
  ChevronRight,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react-native'
import { ApiError, type Transaction, type TransactionType } from '@orrery/api-client'
import { AppHeader } from '@/components/AppHeader'
import { FloatingAddButton } from '@/components/FloatingAddButton'
import { CategoryGlyph } from '@/components/Glyphs'
import { PaperBackground } from '@/components/PaperBackground'
import { ReadOnlyBanner } from '@/components/ReadOnlyBanner'
import { Button, PageTitle, Panel, sharedStyles } from '@/components/ui'
import { api } from '@/lib/api'
import { messageForApiError } from '@/lib/errors'
import {
  currentMonthKey,
  formatDayHeading,
  formatMoney,
  formatSignedMoney,
  monthLabel,
  monthRange,
  shiftMonth,
} from '@/lib/format'
import { useSession } from '@/session/session-context'
import { colors, fonts, radius, spacing } from '@/theme/tokens'

type TypeFilter = 'all' | TransactionType

function signedForType(tx: Transaction): 'plus' | 'minus' | 'none' {
  if (tx.type === 'income') return 'plus'
  if (tx.type === 'expense') return 'minus'
  return 'none'
}

export default function ActivityScreen() {
  const router = useRouter()
  const { activeSpace } = useSession()
  const spaceId = activeSpace?.id
  const currency = activeSpace?.base_currency ?? 'USD'
  const canEdit = activeSpace?.role !== 'viewer'
  const currentMonth = currentMonthKey(activeSpace?.timezone)
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null)
  const month = selectedMonth ?? currentMonth
  const setMonth = (update: (value: string) => string) => setSelectedMonth(update(month))

  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [accountFilter, setAccountFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const deferredSearch = useDeferredValue(search.trim())
  const range = useMemo(() => monthRange(month), [month])

  const summaryQuery = useQuery({
    queryKey: ['overview', spaceId, month],
    enabled: Boolean(spaceId),
    queryFn: () => {
      if (!spaceId) throw new Error('No active space')
      return api.getOverview(spaceId, month)
    },
  })

  const accountsQuery = useQuery({
    queryKey: ['accounts', spaceId],
    enabled: Boolean(spaceId),
    queryFn: () => {
      if (!spaceId) throw new Error('No active space')
      return api.listAccounts(spaceId, true)
    },
  })

  const categoriesQuery = useQuery({
    queryKey: ['categories', spaceId, 'all'],
    enabled: Boolean(spaceId),
    queryFn: () => {
      if (!spaceId) throw new Error('No active space')
      return api.listCategories(spaceId, true)
    },
  })

  const transactionsQuery = useInfiniteQuery({
    queryKey: [
      'transactions',
      spaceId,
      month,
      typeFilter,
      accountFilter,
      categoryFilter,
      deferredSearch,
    ],
    enabled: Boolean(spaceId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => {
      if (!spaceId) throw new Error('No active space')
      return api.listTransactions(spaceId, {
        from: range.from,
        to: range.to,
        ...(typeFilter !== 'all' ? { type: typeFilter } : {}),
        ...(accountFilter !== 'all' ? { account_id: accountFilter } : {}),
        ...(categoryFilter !== 'all' ? { category_id: categoryFilter } : {}),
        ...(deferredSearch ? { q: deferredSearch } : {}),
        limit: 50,
        ...(pageParam ? { cursor: pageParam } : {}),
      })
    },
    getNextPageParam: (lastPage) => lastPage.next_cursor ?? undefined,
  })

  const accounts = accountsQuery.data?.accounts ?? []
  const categories = categoriesQuery.data ?? []
  const transactions = useMemo(
    () => transactionsQuery.data?.pages.flatMap((page) => page.transactions) ?? [],
    [transactionsQuery.data],
  )
  const accountById = useMemo(
    () => new Map(accounts.map((account) => [account.id, account])),
    [accounts],
  )
  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  )

  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>()
    for (const tx of transactions) {
      const list = map.get(tx.date) ?? []
      list.push(tx)
      map.set(tx.date, list)
    }
    return [...map.entries()]
  }, [transactions])

  const filterCategories = useMemo(() => {
    const kind = typeFilter === 'income' ? 'income' : typeFilter === 'expense' ? 'expense' : null
    return categories.filter(
      (category) =>
        (!kind || category.kind === kind) &&
        (!category.archived_at || category.id === categoryFilter),
    )
  }, [categories, categoryFilter, typeFilter])

  const summary = summaryQuery.data?.summary
  const filtersActive =
    typeFilter !== 'all' ||
    accountFilter !== 'all' ||
    categoryFilter !== 'all' ||
    search.trim() !== ''
  const transactionsLoading = transactionsQuery.isLoading

  function changeType(next: TypeFilter) {
    setTypeFilter(next)
    if (next === 'transfer') {
      setCategoryFilter('all')
    } else if (categoryFilter !== 'all') {
      const category = categoryById.get(categoryFilter)
      if (!category || (next !== 'all' && category.kind !== (next === 'income' ? 'income' : 'expense'))) {
        setCategoryFilter('all')
      }
    }
  }

  function clearFilters() {
    setTypeFilter('all')
    setAccountFilter('all')
    setCategoryFilter('all')
    setSearch('')
  }

  function refreshAll() {
    void transactionsQuery.refetch()
    void summaryQuery.refetch()
    void accountsQuery.refetch()
    void categoriesQuery.refetch()
  }

  function transactionMeta(tx: Transaction): string {
    const category = tx.category_id ? categoryById.get(tx.category_id) : undefined
    if (tx.type === 'transfer') {
      const source = tx.source_account_id ? accountById.get(tx.source_account_id)?.name : undefined
      const target = tx.target_account_id ? accountById.get(tx.target_account_id)?.name : undefined
      return `${source ?? 'Account'} → ${target ?? 'Account'}`
    }
    const account = tx.source_account_id
      ? accountById.get(tx.source_account_id)?.name
      : tx.target_account_id
        ? accountById.get(tx.target_account_id)?.name
        : undefined
    return `${category?.name ?? 'Uncategorized'} · ${account ?? 'Account'}`
  }

  function transactionTitle(tx: Transaction): string {
    if (tx.note) return tx.note
    if (tx.type === 'transfer') return 'Transfer'
    const category = tx.category_id ? categoryById.get(tx.category_id) : undefined
    return category?.name ?? (tx.type === 'income' ? 'Income' : 'Expense')
  }

  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StatusBar style="light" />
      <AppHeader />
      <ScrollView
        contentContainerStyle={sharedStyles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={
              transactionsQuery.isRefetching && !transactionsQuery.isFetchingNextPage
            }
            onRefresh={refreshAll}
            tintColor={colors.ink}
          />
        }
      >
        <PageTitle
          title="Transactions"
          subtitle={`${activeSpace?.name ?? 'Space'} · newest first`}
        />
        {!canEdit ? <ReadOnlyBanner /> : null}

        <Panel dark style={styles.summaryPanel}>
          <View style={styles.summaryMonthRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              onPress={() => setMonth((value) => shiftMonth(value, -1))}
              style={styles.monthArrow}
            >
              <ChevronLeft color={colors.signal} size={15} />
            </Pressable>
            <Text style={styles.summaryMonth}>{monthLabel(month).toUpperCase()}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next month"
              disabled={month >= currentMonth}
              onPress={() => setMonth((value) => shiftMonth(value, 1))}
              style={[styles.monthArrow, month >= currentMonth && styles.disabled]}
            >
              <ChevronRight color={colors.signal} size={15} />
            </Pressable>
          </View>
          <View style={styles.summaryCells}>
            <SummaryCell
              label="Income"
              value={
                summary
                  ? formatSignedMoney(summary.income_minor, currency, 'plus')
                  : '—'
              }
              color={colors.incomeBright}
            />
            <SummaryCell
              label="Expenses"
              value={
                summary
                  ? formatSignedMoney(summary.expenses_minor, currency, 'minus')
                  : '—'
              }
              color={colors.expenseBright}
            />
            <SummaryCell
              label="Net"
              value={
                summary
                  ? formatSignedMoney(
                      summary.net_savings_minor,
                      currency,
                      summary.net_savings_minor < 0 ? 'minus' : 'plus',
                    )
                  : '—'
              }
              color={colors.signal}
            />
          </View>
        </Panel>

        <View style={styles.searchRow}>
          <View style={styles.searchField}>
            <Search color={colors.inkFaint} size={15} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search notes"
              placeholderTextColor={colors.inkFaint}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              style={styles.searchInput}
            />
            {search ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                onPress={() => setSearch('')}
              >
                <X color={colors.inkFaint} size={15} />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Toggle filters"
            accessibilityState={{ expanded: showFilters }}
            onPress={() => setShowFilters((value) => !value)}
            style={[styles.filterButton, (showFilters || filtersActive) && styles.filterButtonActive]}
          >
            <SlidersHorizontal
              color={(showFilters || filtersActive) ? colors.ink : colors.inkSoft}
              size={17}
            />
          </Pressable>
        </View>

        <View style={styles.typeChips}>
          {(
            [
              ['all', 'All'],
              ['expense', 'Expense'],
              ['income', 'Income'],
              ['transfer', 'Transfer'],
            ] as const
          ).map(([value, label]) => {
            const active = typeFilter === value
            return (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => changeType(value)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
              </Pressable>
            )
          })}
          {filtersActive ? (
            <Pressable onPress={clearFilters} style={styles.clearFilters}>
              <Text style={styles.clearFiltersText}>Clear</Text>
            </Pressable>
          ) : null}
        </View>

        {showFilters ? (
          <Panel style={styles.filterPanel}>
            <Text style={styles.filterLabel}>Account</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.filterChipRow}>
                <FilterChip
                  label="All accounts"
                  active={accountFilter === 'all'}
                  onPress={() => setAccountFilter('all')}
                />
                {accounts.map((account) => (
                  <FilterChip
                    key={account.id}
                    label={account.name}
                    active={accountFilter === account.id}
                    onPress={() => setAccountFilter(account.id)}
                  />
                ))}
              </View>
            </ScrollView>

            {typeFilter !== 'transfer' ? (
              <>
                <Text style={[styles.filterLabel, { marginTop: 10 }]}>Category</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={styles.filterChipRow}>
                    <FilterChip
                      label="All categories"
                      active={categoryFilter === 'all'}
                      onPress={() => setCategoryFilter('all')}
                    />
                    {filterCategories.map((category) => (
                      <FilterChip
                        key={category.id}
                        label={category.name + (category.archived_at ? ' (archived)' : '')}
                        active={categoryFilter === category.id}
                        onPress={() => setCategoryFilter(category.id)}
                      />
                    ))}
                  </View>
                </ScrollView>
              </>
            ) : null}
          </Panel>
        ) : null}

        {transactionsLoading ? (
          <Panel style={styles.statePanel}>
            <ActivityIndicator color={colors.ink} />
            <Text style={sharedStyles.mutedText}>Loading transactions…</Text>
          </Panel>
        ) : transactionsQuery.isError ? (
          <Panel style={styles.errorPanel}>
            <Text style={styles.errorTitle}>Couldn't load transactions</Text>
            <Text style={sharedStyles.mutedText}>
              {transactionsQuery.error instanceof ApiError
                ? transactionsQuery.error.message
                : messageForApiError(
                    transactionsQuery.error,
                    'Check your connection and try again.',
                  )}
            </Text>
            <Button
              title="Try again"
              variant="secondary"
              onPress={() => void transactionsQuery.refetch()}
              style={{ marginTop: 10 }}
            />
          </Panel>
        ) : transactions.length === 0 ? (
          <Panel style={styles.emptyPanel}>
            <Text style={styles.emptyTitle}>
              {filtersActive ? 'No matching transactions' : 'No entries this month'}
            </Text>
            <Text style={sharedStyles.mutedText}>
              {filtersActive
                ? 'Try a different search, month, or filter combination.'
                : canEdit
                  ? 'Tap the + button to record income or an expense, or move to another month.'
                  : 'There are no transactions in this month for this space.'}
            </Text>
            {filtersActive ? (
              <Button
                title="Clear filters"
                variant="secondary"
                onPress={clearFilters}
                style={{ marginTop: 10, alignSelf: 'flex-start' }}
              />
            ) : null}
          </Panel>
        ) : (
          <Panel style={styles.listPanel}>
            {groups.map(([date, items]) => (
              <View key={date}>
                <View style={styles.dayHead}>
                  <Text style={styles.dayHeadText}>{formatDayHeading(date).toUpperCase()}</Text>
                </View>
                {items.map((tx, index) => {
                  const category = tx.category_id ? categoryById.get(tx.category_id) : undefined
                  const toneColor =
                    tx.type === 'income'
                      ? colors.income
                      : tx.type === 'expense'
                        ? colors.expense
                        : colors.transfer
                  return (
                    <Pressable
                      key={tx.id}
                      accessibilityRole="button"
                      onPress={() => router.push(`/transaction/${tx.id}`)}
                      style={({ pressed }) => [
                        styles.txRow,
                        index > 0 && styles.rowDivider,
                        pressed && styles.rowPressed,
                      ]}
                    >
                      <CategoryGlyph
                        categoryName={category?.name}
                        type={tx.type}
                        size={30}
                      />
                      <View style={styles.txMain}>
                        <Text style={styles.txTitle} numberOfLines={1}>
                          {transactionTitle(tx)}
                        </Text>
                        <Text style={styles.txMeta} numberOfLines={1}>
                          {transactionMeta(tx)}
                        </Text>
                      </View>
                      <Text style={[styles.txAmount, { color: toneColor }]}>
                        {formatSignedMoney(tx.amount_minor, currency, signedForType(tx))}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            ))}

            {transactionsQuery.hasNextPage ? (
              <View style={styles.loadMore}>
                <Button
                  title={
                    transactionsQuery.isFetchingNextPage ? 'Loading more…' : 'Load more'
                  }
                  variant="secondary"
                  loading={transactionsQuery.isFetchingNextPage}
                  onPress={() => void transactionsQuery.fetchNextPage()}
                />
              </View>
            ) : (
              <View style={styles.listFoot}>
                <Text style={styles.listFootText}>
                  {transactions.length} {transactions.length === 1 ? 'entry' : 'entries'} ·{' '}
                  {formatMoney(
                    transactions.reduce(
                      (sum, tx) => sum + (tx.type === 'expense' ? -tx.amount_minor : tx.type === 'income' ? tx.amount_minor : 0),
                      0,
                    ),
                    currency,
                  )}{' '}
                  net on this page
                </Text>
              </View>
            )}
          </Panel>
        )}

        <View style={{ height: spacing.md }} />
      </ScrollView>
      {canEdit ? <FloatingAddButton /> : null}
    </View>
  )
}

function SummaryCell({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={styles.summaryCell}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={[styles.summaryValue, { color }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}>
        {value}
      </Text>
    </View>
  )
}

function FilterChip({
  label,
  active,
  onPress,
}: {
  label: string
  active: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.filterChip, active && styles.filterChipActive]}
    >
      <Text style={[styles.filterChipText, active && styles.filterChipTextActive]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  summaryPanel: {
    paddingHorizontal: 13,
    paddingTop: 11,
    paddingBottom: 12,
  },
  summaryMonthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthArrow: {
    width: 28,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
  },
  disabled: { opacity: 0.35 },
  summaryMonth: {
    fontFamily: fonts.sansBold,
    fontSize: 9,
    letterSpacing: 1.2,
    color: 'rgba(255,255,255,0.62)',
  },
  summaryCells: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  summaryCell: {
    flex: 1,
    minWidth: 0,
  },
  summaryLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 8.5,
    letterSpacing: 1.1,
    color: 'rgba(255,255,255,0.62)',
    marginBottom: 3,
  },
  summaryValue: {
    fontFamily: fonts.figureSemiBold,
    fontSize: 17,
    lineHeight: 19,
    letterSpacing: -0.4,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  searchField: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 8,
    fontFamily: fonts.sans,
    fontSize: 12.5,
    color: colors.ink,
  },
  filterButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  filterButtonActive: {
    borderColor: colors.ink,
    backgroundColor: colors.surfaceSoft,
  },
  typeChips: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 9,
    marginBottom: 12,
  },
  chip: {
    minHeight: 28,
    justifyContent: 'center',
    paddingHorizontal: 9,
    borderRadius: radius.chip,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  chipActive: {
    borderColor: colors.carbon900,
    backgroundColor: colors.carbon900,
  },
  chipText: {
    fontFamily: fonts.sansBold,
    fontSize: 9.5,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: colors.inkSoft,
  },
  chipTextActive: {
    color: colors.signal,
  },
  clearFilters: {
    marginLeft: 'auto',
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  clearFiltersText: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    color: colors.carbon700,
  },
  filterPanel: {
    padding: 12,
    marginBottom: 12,
  },
  filterLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 8.5,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    color: colors.inkFaint,
    marginBottom: 6,
  },
  filterChipRow: {
    flexDirection: 'row',
    gap: 6,
    paddingRight: 8,
  },
  filterChip: {
    maxWidth: 180,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: radius.chip,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  filterChipActive: {
    borderColor: colors.ink,
    backgroundColor: colors.surfaceSoft,
  },
  filterChipText: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 10.5,
    color: colors.inkSoft,
  },
  filterChipTextActive: {
    color: colors.ink,
  },
  statePanel: {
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
  emptyPanel: {
    padding: 18,
    gap: 6,
  },
  emptyTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 17,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  listPanel: {
    padding: 0,
    overflow: 'hidden',
  },
  dayHead: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: colors.surfaceSoft,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  dayHeadText: {
    fontFamily: fonts.sansBold,
    fontSize: 8.5,
    letterSpacing: 1.1,
    color: colors.inkFaint,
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
  rowPressed: {
    backgroundColor: colors.surfaceSoft,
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
  loadMore: {
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  listFoot: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.surfaceSoft,
  },
  listFootText: {
    fontFamily: fonts.sans,
    fontSize: 9.5,
    color: colors.inkSoft,
  },
})
