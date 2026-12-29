import { useMemo, useState } from 'react'
import { useLocalSearchParams, useRouter } from 'expo-router'
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Info, Pencil, Trash2 } from 'lucide-react-native'
import { ApiError } from '@orrery/api-client'
import { CategoryGlyph } from '@/components/Glyphs'
import { PaperBackground } from '@/components/PaperBackground'
import { ReadOnlyBanner } from '@/components/ReadOnlyBanner'
import { StackHeader } from '@/components/StackHeader'
import { Button, ErrorBanner, Panel } from '@/components/ui'
import { invalidateLedger } from '@/features/transactions/TransactionEditor'
import { api } from '@/lib/api'
import { messageForApiError } from '@/lib/errors'
import { formatDate, formatMoney, formatSignedMoney } from '@/lib/format'
import { useSession } from '@/session/session-context'
import { accountTypeTones, colors, fonts, radius, spacing } from '@/theme/tokens'

function typeLabel(type: 'income' | 'expense' | 'transfer'): string {
  return type === 'income' ? 'Income' : type === 'expense' ? 'Expense' : 'Transfer'
}

export default function TransactionDetailScreen() {
  const router = useRouter()
  const params = useLocalSearchParams<{ id: string }>()
  const transactionId = params.id
  const queryClient = useQueryClient()
  const { activeSpace } = useSession()
  const spaceId = activeSpace?.id
  const currency = activeSpace?.base_currency ?? 'USD'
  const canEdit = activeSpace?.role !== 'viewer'
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const transactionQuery = useQuery({
    queryKey: ['transaction', spaceId, transactionId],
    enabled: Boolean(spaceId && transactionId),
    queryFn: () => {
      if (!spaceId || !transactionId) throw new Error('No transaction')
      return api.getTransaction(spaceId, transactionId)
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

  const tx = transactionQuery.data
  const accounts = useMemo(() => accountsQuery.data?.accounts ?? [], [accountsQuery.data])
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data])
  const source = tx?.source_account_id
    ? accounts.find((account) => account.id === tx.source_account_id)
    : undefined
  const target = tx?.target_account_id
    ? accounts.find((account) => account.id === tx.target_account_id)
    : undefined
  const category = tx?.category_id
    ? categories.find((item) => item.id === tx.category_id)
    : undefined

  async function performDelete() {
    if (!spaceId || !transactionId || deleting) return
    setDeleting(true)
    setDeleteError('')
    try {
      await api.deleteTransaction(spaceId, transactionId)
      await invalidateLedger(queryClient, spaceId)
      if (router.canGoBack()) router.back()
      else router.replace('/activity')
    } catch (caught) {
      setDeleteError(messageForApiError(caught, 'Could not delete this transaction.'))
    } finally {
      setDeleting(false)
    }
  }

  function confirmDelete() {
    if (!tx) return
    const title = tx.note || (tx.type === 'transfer' ? 'this transfer' : `this ${tx.type}`)
    Alert.alert(
      'Delete transaction?',
      `Delete “${title}”? Account balances and monthly summaries will update.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void performDelete() },
      ],
    )
  }

  const sign = tx?.type === 'income' ? 'plus' : tx?.type === 'expense' ? 'minus' : 'none'
  const amountColor =
    tx?.type === 'income'
      ? colors.income
      : tx?.type === 'expense'
        ? colors.expense
        : colors.transfer

  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StackHeader
        title="Transaction"
        subtitle={`${activeSpace?.name ?? 'Space'} · ${currency}`}
        onBack={() => {
          if (router.canGoBack()) router.back()
          else router.replace('/activity')
        }}
        right={
          tx && canEdit ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit transaction"
              onPress={() => router.push(`/transaction/${tx.id}/edit`)}
              style={styles.headerButton}
            >
              <Pencil color={colors.signal} size={16} strokeWidth={2} />
            </Pressable>
          ) : undefined
        }
      />

      {transactionQuery.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.ink} />
          <Text style={styles.muted}>Loading transaction…</Text>
        </View>
      ) : transactionQuery.isError || !tx ? (
        <View style={styles.center}>
          <ErrorBanner
            message={
              transactionQuery.error instanceof ApiError
                ? transactionQuery.error.message
                : messageForApiError(transactionQuery.error, 'Could not load this transaction.')
            }
          />
          <Button
            title="Try again"
            variant="secondary"
            onPress={() => void transactionQuery.refetch()}
            style={{ marginTop: 10, alignSelf: 'stretch' }}
          />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.hero}>
            <View style={styles.heroTop}>
              <CategoryGlyph categoryName={category?.name} type={tx.type} size={52} />
              <View
                style={[
                  styles.typeChip,
                  tx.type === 'income' && styles.typeChipIncome,
                  tx.type === 'transfer' && styles.typeChipTransfer,
                ]}
              >
                <Text
                  style={[
                    styles.typeChipText,
                    tx.type === 'income' && { color: colors.income },
                    tx.type === 'transfer' && { color: colors.transfer },
                  ]}
                >
                  {typeLabel(tx.type)}
                </Text>
              </View>
            </View>
            <Text style={styles.heroTitle}>{tx.note || category?.name || typeLabel(tx.type)}</Text>
            <Text style={[styles.heroAmount, { color: amountColor }]}>
              {formatSignedMoney(tx.amount_minor, currency, sign)}
            </Text>
            <Text style={styles.heroMeta}>
              {formatDate(tx.date, 'long')} · {activeSpace?.name ?? 'Space'}
            </Text>
          </View>

          {!canEdit ? <ReadOnlyBanner /> : null}

          <Panel style={styles.detailsPanel}>
            {tx.type === 'expense' && source ? (
              <DetailRow
                label="Paid from"
                value={source.name}
                sub={`${accountTypeTones[source.type]?.label ?? 'Account'} · ${formatMoney(source.current_balance_minor, currency)}`}
              />
            ) : null}
            {tx.type === 'income' && target ? (
              <DetailRow
                label="Received into"
                value={target.name}
                sub={`${accountTypeTones[target.type]?.label ?? 'Account'} · ${formatMoney(target.current_balance_minor, currency)}`}
              />
            ) : null}
            {tx.type === 'transfer' ? (
              <>
                {source ? (
                  <DetailRow
                    label="From"
                    value={source.name}
                    sub={`${accountTypeTones[source.type]?.label ?? 'Account'} · ${formatMoney(source.current_balance_minor, currency)}`}
                  />
                ) : null}
                {target ? (
                  <DetailRow
                    label="To"
                    value={target.name}
                    sub={`${accountTypeTones[target.type]?.label ?? 'Account'} · ${formatMoney(target.current_balance_minor, currency)}`}
                  />
                ) : null}
              </>
            ) : null}
            {tx.type !== 'transfer' ? (
              <DetailRow
                label="Category"
                value={category?.name ?? 'Uncategorized'}
                sub={
                  category?.archived_at
                    ? 'Archived category'
                    : category?.is_default
                      ? 'Default category'
                      : 'Category'
                }
              />
            ) : null}
            <DetailRow label="Date" value={formatDate(tx.date, 'long')} />
            {tx.note ? <DetailRow label="Note" value={tx.note} /> : null}
            <DetailRow
              label={tx.type === 'transfer' ? 'Transfer' : 'Entry'}
              value={formatMoney(tx.amount_minor, currency)}
              sub={tx.type === 'transfer' ? 'Not income or expense' : undefined}
              last
            />
          </Panel>

          <Panel style={styles.impactPanel}>
            <Info color={colors.inkSoft} size={14} strokeWidth={1.9} />
            <Text style={styles.impactText}>
              {tx.type === 'expense'
                ? `This expense reduced ${source?.name ?? 'the source account'} by ${formatMoney(tx.amount_minor, currency)}. It counts toward that month's expenses, not transfers or assets.`
                : tx.type === 'income'
                  ? `This income increased ${target?.name ?? 'the target account'} by ${formatMoney(tx.amount_minor, currency)}. It counts toward monthly income.`
                  : `This transfer moved ${formatMoney(tx.amount_minor, currency)} from ${source?.name ?? 'the source account'} to ${target?.name ?? 'the target account'}. Transfers never count as income or expenses.`}
            </Text>
          </Panel>

          {canEdit ? (
            <>
              <ErrorBanner message={deleteError} />

              <View style={styles.actions}>
                <Button
                  title="Edit transaction"
                  variant="secondary"
                  onPress={() => router.push(`/transaction/${tx.id}/edit`)}
                  leftIcon={<Pencil color={colors.ink} size={16} strokeWidth={2} />}
                />
                <Button
                  title="Delete transaction"
                  variant="dangerSoft"
                  loading={deleting}
                  onPress={confirmDelete}
                  leftIcon={<Trash2 color={colors.ink} size={16} strokeWidth={2} />}
                />
              </View>
              <Text style={styles.helper}>
                Deleting asks for confirmation first. Balances and the monthly summary update when
                it commits.
              </Text>
            </>
          ) : null}
        </ScrollView>
      )}
    </View>
  )
}

function DetailRow({
  label,
  value,
  sub,
  last = false,
}: {
  label: string
  value: string
  sub?: string
  last?: boolean
}) {
  return (
    <View style={[styles.detailRow, !last && styles.detailRowDivider]}>
      <Text style={styles.detailLabel}>{label}</Text>
      <View style={styles.detailValueWrap}>
        <Text style={styles.detailValue}>{value}</Text>
        {sub ? <Text style={styles.detailSub}>{sub}</Text> : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  headerButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: 10,
  },
  muted: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: colors.inkSoft,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  hero: {
    paddingHorizontal: 4,
    paddingTop: 4,
    paddingBottom: 2,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  typeChip: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.chip,
    backgroundColor: colors.expenseSoft,
  },
  typeChipIncome: {
    backgroundColor: colors.incomeSoft,
  },
  typeChipTransfer: {
    backgroundColor: colors.transferSoft,
  },
  typeChipText: {
    fontFamily: fonts.sansBold,
    fontSize: 8,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.expense,
  },
  heroTitle: {
    marginTop: 13,
    fontFamily: fonts.sansBold,
    fontSize: 19,
    lineHeight: 22,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  heroAmount: {
    marginTop: 5,
    fontFamily: fonts.figureSemiBold,
    fontSize: 38,
    lineHeight: 40,
    letterSpacing: -1.5,
  },
  heroMeta: {
    marginTop: 6,
    fontFamily: fonts.sans,
    fontSize: 10.5,
    color: colors.inkSoft,
  },
  detailsPanel: {
    paddingHorizontal: 13,
    paddingVertical: 2,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 16,
    paddingVertical: 11,
  },
  detailRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(214, 214, 211, 0.75)',
  },
  detailLabel: {
    width: 78,
    fontFamily: fonts.sansBold,
    fontSize: 8.5,
    lineHeight: 13,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.inkFaint,
    paddingTop: 2,
  },
  detailValueWrap: {
    flex: 1,
    alignItems: 'flex-end',
  },
  detailValue: {
    fontFamily: fonts.sansBold,
    fontSize: 12,
    lineHeight: 17,
    color: colors.ink,
    textAlign: 'right',
  },
  detailSub: {
    marginTop: 1,
    fontFamily: fonts.sans,
    fontSize: 9.5,
    lineHeight: 13,
    color: colors.inkSoft,
    textAlign: 'right',
  },
  impactPanel: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 11,
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.control,
  },
  impactText: {
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: 10.5,
    lineHeight: 15.5,
    color: colors.inkSoft,
  },
  actions: {
    gap: 8,
    marginTop: 2,
  },
  helper: {
    fontFamily: fonts.sans,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.inkSoft,
    paddingHorizontal: 2,
  },
})

