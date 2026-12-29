import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'expo-router'
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ChevronDown, Trash2 } from 'lucide-react-native'
import {
  ApiError,
  type TransactionInput,
  type TransactionType,
} from '@orrery/api-client'
import { AccountGlyph, CategoryGlyph } from '@/components/Glyphs'
import { PaperBackground } from '@/components/PaperBackground'
import { SelectionModal, type SelectionOption } from '@/components/SelectionModal'
import { StackHeader } from '@/components/StackHeader'
import { Button, ErrorBanner } from '@/components/ui'
import { api } from '@/lib/api'
import { messageForApiError } from '@/lib/errors'
import { formatAmountInput, formatMoney, parseAmount, todayInTimeZone } from '@/lib/format'
import { useSession } from '@/session/session-context'
import { accountTypeTones, colors, fonts, radius, spacing } from '@/theme/tokens'

type PickerKind = 'category' | 'source' | 'target' | null

function fieldErrorsFromApi(error: ApiError): Record<string, string> {
  const next: Record<string, string> = {}
  for (const detail of error.details) next[detail.field] = detail.message
  return next
}

export function TransactionEditor({ transactionId }: { transactionId?: string }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const insets = useSafeAreaInsets()
  const { activeSpace } = useSession()
  const spaceId = activeSpace?.id
  const currency = activeSpace?.base_currency ?? 'USD'
  const isEditing = Boolean(transactionId)

  const [type, setType] = useState<TransactionType>('expense')
  const [amountText, setAmountText] = useState('')
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [sourceId, setSourceId] = useState<string | null>(null)
  const [targetId, setTargetId] = useState<string | null>(null)
  const [date, setDate] = useState(() => todayInTimeZone(activeSpace?.timezone))
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [picker, setPicker] = useState<PickerKind>(null)
  const initialized = useRef(false)
  const idempotencyKey = useRef(
    `txn-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
  )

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

  const transactionQuery = useQuery({
    queryKey: ['transaction', spaceId, transactionId],
    enabled: Boolean(spaceId && transactionId),
    queryFn: () => {
      if (!spaceId || !transactionId) throw new Error('No transaction')
      return api.getTransaction(spaceId, transactionId)
    },
  })

  const accounts = useMemo(() => accountsQuery.data?.accounts ?? [], [accountsQuery.data])
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data])
  const existing = transactionQuery.data

  useEffect(() => {
    if (!existing || initialized.current) return
    initialized.current = true
    setType(existing.type)
    setAmountText(formatAmountInput(existing.amount_minor, currency))
    setCategoryId(existing.category_id)
    setSourceId(existing.source_account_id)
    setTargetId(existing.target_account_id)
    setDate(existing.date)
    setNote(existing.note ?? '')
  }, [currency, existing])

  const categoryKind = type === 'income' ? 'income' : 'expense'
  const selectableCategories = useMemo(() => {
    if (type === 'transfer') return []
    return categories.filter(
      (category) =>
        category.kind === categoryKind &&
        (!category.archived_at || category.id === categoryId),
    )
  }, [categories, categoryId, categoryKind, type])

  const selectableAccounts = useMemo(() => {
    const active = accounts.filter((account) => !account.archived_at)
    const keepIds = [sourceId, targetId].filter(Boolean)
    const retained = accounts.filter(
      (account) => account.archived_at && keepIds.includes(account.id),
    )
    return [...active, ...retained]
  }, [accounts, sourceId, targetId])

  const selectedCategory = categories.find((category) => category.id === categoryId) ?? null
  const selectedSource = accounts.find((account) => account.id === sourceId) ?? null
  const selectedTarget = accounts.find((account) => account.id === targetId) ?? null

  const categoryOptions: SelectionOption[] = selectableCategories.map((category) => ({
    value: category.id,
    label: category.name,
    sub: category.archived_at ? 'Archived category' : category.is_default ? 'Default category' : 'Custom category',
  }))

  const accountOptions: SelectionOption[] = selectableAccounts.map((account) => ({
    value: account.id,
    label: account.name,
    sub: `${accountTypeTones[account.type]?.label ?? 'Account'} · ${formatMoney(account.current_balance_minor, currency)}${account.archived_at ? ' · Archived' : ''}`,
  }))

  function handleTypeChange(next: TransactionType) {
    setType(next)
    setErrors({})
    setFormError('')
    if (next === 'transfer') {
      setCategoryId(null)
    } else {
      const nextKind = next === 'income' ? 'income' : 'expense'
      const current = categories.find((category) => category.id === categoryId)
      if (current && current.kind !== nextKind) setCategoryId(null)
    }
  }

  async function handleSubmit() {
    if (submitting || !spaceId) return
    const nextErrors: Record<string, string> = {}
    const parsed = parseAmount(amountText, currency)
    if (!parsed.ok) nextErrors.amount_minor = parsed.error

    if (type !== 'transfer' && !categoryId) {
      nextErrors.category_id = 'Choose a category.'
    }
    if ((type === 'expense' || type === 'transfer') && !sourceId) {
      nextErrors.source_account_id = 'Choose an account.'
    }
    if ((type === 'income' || type === 'transfer') && !targetId) {
      nextErrors.target_account_id = 'Choose an account.'
    }
    if (type === 'transfer' && sourceId && targetId && sourceId === targetId) {
      nextErrors.target_account_id = 'Choose a different account.'
    }
    const trimmedDate = date.trim()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
      nextErrors.date = 'Use YYYY-MM-DD, like 2026-12-29.'
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    const input: TransactionInput = {
      type,
      amount_minor: parsed.ok ? parsed.minor : 0,
      date: trimmedDate,
      note: note.trim() ? note.trim() : null,
      category_id: type === 'transfer' ? null : categoryId,
      source_account_id: type === 'income' ? null : sourceId,
      target_account_id: type === 'expense' ? null : targetId,
    }

    setSubmitting(true)
    setErrors({})
    setFormError('')
    try {
      if (transactionId) {
        await api.updateTransaction(spaceId, transactionId, input)
      } else {
        await api.createTransaction(spaceId, input, idempotencyKey.current)
      }
      await invalidateLedger(queryClient, spaceId)
      if (router.canGoBack()) {
        router.back()
      } else {
        router.replace('/activity')
      }
    } catch (caught) {
      if (caught instanceof ApiError) {
        setErrors(fieldErrorsFromApi(caught))
        setFormError(
          caught.code === 'network_error'
            ? messageForApiError(caught, 'Could not save this transaction.')
            : caught.message,
        )
      } else {
        setFormError('Could not save this transaction. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  async function performDelete() {
    if (!spaceId || !transactionId || deleting) return
    setDeleting(true)
    setFormError('')
    try {
      await api.deleteTransaction(spaceId, transactionId)
      await invalidateLedger(queryClient, spaceId)
      if (router.canGoBack()) {
        router.back()
      } else {
        router.replace('/activity')
      }
    } catch (caught) {
      setFormError(messageForApiError(caught, 'Could not delete this transaction.'))
    } finally {
      setDeleting(false)
    }
  }

  function confirmDelete() {
    const title = existing?.note || (type === 'transfer' ? 'this transfer' : `this ${type}`)
    Alert.alert(
      'Delete transaction?',
      `Delete “${title}”? Account balances and monthly summaries will update.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => void performDelete(),
        },
      ],
    )
  }

  const loadingInitial =
    (isEditing && transactionQuery.isLoading) || accountsQuery.isLoading || categoriesQuery.isLoading
  const loadError = isEditing && transactionQuery.isError ? transactionQuery.error : null

  const saveTitle = isEditing
    ? 'Save changes'
    : type === 'income'
      ? 'Save income'
      : type === 'transfer'
        ? 'Save transfer'
        : 'Save expense'

  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StackHeader
        title={isEditing ? 'Edit transaction' : 'Add transaction'}
        subtitle={`${activeSpace?.name ?? 'Space'} · ${currency}`}
        close={!isEditing}
        onBack={() => {
          if (router.canGoBack()) router.back()
          else router.replace('/overview')
        }}
      />

      {loadingInitial ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.ink} />
          <Text style={styles.muted}>Loading the ledger…</Text>
        </View>
      ) : loadError ? (
        <View style={styles.center}>
          <ErrorBanner
            message={
              loadError instanceof ApiError ? loadError.message : 'Could not load this transaction.'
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
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.segmented}>
              {(
                [
                  ['expense', 'Expense'],
                  ['income', 'Income'],
                  ['transfer', 'Transfer'],
                ] as const
              ).map(([value, label]) => {
                const active = type === value
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => handleTypeChange(value)}
                    style={[styles.segment, active && styles.segmentActive]}
                  >
                    <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                      {label}
                    </Text>
                  </Pressable>
                )
              })}
            </View>

            <ErrorBanner message={formError} />

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Amount</Text>
              <View style={[styles.amountBox, errors.amount_minor && styles.fieldErrorBorder]}>
                <View style={styles.currencyChip}>
                  <Text style={styles.currencyChipText}>{currency}</Text>
                </View>
                <TextInput
                  testID="transaction-amount"
                  value={amountText}
                  onChangeText={(value) => {
                    setAmountText(value)
                    if (errors.amount_minor) setErrors((current) => ({ ...current, amount_minor: '' }))
                  }}
                  placeholder="0.00"
                  placeholderTextColor={colors.inkFaint}
                  keyboardType="decimal-pad"
                  style={styles.amountInput}
                  accessibilityLabel="Amount"
                />
              </View>
              {errors.amount_minor ? <Text style={styles.errorText}>• {errors.amount_minor}</Text> : null}
            </View>

            {type !== 'transfer' ? (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Category</Text>
                <Pressable
                  testID="transaction-category"
                  accessibilityRole="button"
                  onPress={() => setPicker('category')}
                  style={[styles.selectField, errors.category_id && styles.fieldErrorBorder]}
                >
                  <CategoryGlyph
                    categoryName={selectedCategory?.name}
                    type={type}
                    size={30}
                  />
                  <View style={styles.selectText}>
                    <Text style={styles.selectTitle}>
                      {selectedCategory?.name ?? 'Choose a category'}
                    </Text>
                    <Text style={styles.selectSub}>
                      {type === 'income' ? 'Income category' : 'Expense category'}
                    </Text>
                  </View>
                  <ChevronDown color={colors.inkFaint} size={16} />
                </Pressable>
                {errors.category_id ? (
                  <Text style={styles.errorText}>• {errors.category_id}</Text>
                ) : null}
              </View>
            ) : null}

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Date</Text>
              <TextInput
                testID="transaction-date"
                value={date}
                onChangeText={(value) => {
                  setDate(value)
                  if (errors.date) setErrors((current) => ({ ...current, date: '' }))
                }}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.inkFaint}
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.input, errors.date && styles.fieldErrorBorder]}
              />
              {errors.date ? <Text style={styles.errorText}>• {errors.date}</Text> : null}
            </View>

            {type === 'expense' || type === 'transfer' ? (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>{type === 'transfer' ? 'From' : 'Paid from'}</Text>
                <Pressable
                  testID="transaction-source"
                  accessibilityRole="button"
                  onPress={() => setPicker('source')}
                  style={[styles.selectField, errors.source_account_id && styles.fieldErrorBorder]}
                >
                  {selectedSource ? (
                    <AccountGlyph type={selectedSource.type} size={30} />
                  ) : (
                    <View style={styles.emptyGlyph} />
                  )}
                  <View style={styles.selectText}>
                    <Text style={styles.selectTitle}>
                      {selectedSource?.name ?? 'Choose an account'}
                    </Text>
                    <Text style={styles.selectSub}>
                      {selectedSource
                        ? `${formatMoney(selectedSource.current_balance_minor, currency)}${selectedSource.archived_at ? ' · Archived' : ''}`
                        : 'Where the money leaves'}
                    </Text>
                  </View>
                  <ChevronDown color={colors.inkFaint} size={16} />
                </Pressable>
                {errors.source_account_id ? (
                  <Text style={styles.errorText}>• {errors.source_account_id}</Text>
                ) : null}
              </View>
            ) : null}

            {type === 'income' || type === 'transfer' ? (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>{type === 'transfer' ? 'To' : 'Received into'}</Text>
                <Pressable
                  testID="transaction-target"
                  accessibilityRole="button"
                  onPress={() => setPicker('target')}
                  style={[styles.selectField, errors.target_account_id && styles.fieldErrorBorder]}
                >
                  {selectedTarget ? (
                    <AccountGlyph type={selectedTarget.type} size={30} />
                  ) : (
                    <View style={styles.emptyGlyph} />
                  )}
                  <View style={styles.selectText}>
                    <Text style={styles.selectTitle}>
                      {selectedTarget?.name ?? 'Choose an account'}
                    </Text>
                    <Text style={styles.selectSub}>
                      {selectedTarget
                        ? `${formatMoney(selectedTarget.current_balance_minor, currency)}${selectedTarget.archived_at ? ' · Archived' : ''}`
                        : 'Where the money arrives'}
                    </Text>
                  </View>
                  <ChevronDown color={colors.inkFaint} size={16} />
                </Pressable>
                {errors.target_account_id ? (
                  <Text style={styles.errorText}>• {errors.target_account_id}</Text>
                ) : null}
              </View>
            ) : null}

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Note (optional)</Text>
              <TextInput
                testID="transaction-note"
                value={note}
                onChangeText={(value) => {
                  setNote(value)
                  if (errors.note) setErrors((current) => ({ ...current, note: '' }))
                }}
                placeholder="Add a note"
                placeholderTextColor={colors.inkFaint}
                multiline
                maxLength={500}
                style={[styles.input, styles.noteInput, errors.note && styles.fieldErrorBorder]}
              />
              {errors.note ? <Text style={styles.errorText}>• {errors.note}</Text> : null}
            </View>

            {isEditing ? (
              <Button
                title="Delete transaction"
                variant="dangerSoft"
                loading={deleting}
                onPress={confirmDelete}
                leftIcon={<Trash2 color={colors.ink} size={16} strokeWidth={2} />}
                style={{ marginTop: 4 }}
              />
            ) : null}
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
            <Button
              testID="transaction-save"
              title={saveTitle}
              onPress={() => void handleSubmit()}
              loading={submitting}
            />
          </View>
        </KeyboardAvoidingView>
      )}

      <SelectionModal
        visible={picker === 'category'}
        title="Choose a category"
        options={categoryOptions}
        selected={categoryId}
        onClose={() => setPicker(null)}
        onSelect={(value) => {
          setCategoryId(value)
          if (errors.category_id) setErrors((current) => ({ ...current, category_id: '' }))
        }}
        emptyText="No categories of this kind yet. Add one from Categories."
      />
      <SelectionModal
        visible={picker === 'source'}
        title={type === 'transfer' ? 'From account' : 'Paid from'}
        options={accountOptions}
        selected={sourceId}
        onClose={() => setPicker(null)}
        onSelect={(value) => {
          setSourceId(value)
          if (errors.source_account_id) {
            setErrors((current) => ({ ...current, source_account_id: '' }))
          }
        }}
        emptyText="Add an account first from the Accounts tab."
      />
      <SelectionModal
        visible={picker === 'target'}
        title={type === 'transfer' ? 'To account' : 'Received into'}
        options={accountOptions}
        selected={targetId}
        onClose={() => setPicker(null)}
        onSelect={(value) => {
          setTargetId(value)
          if (errors.target_account_id) {
            setErrors((current) => ({ ...current, target_account_id: '' }))
          }
        }}
        emptyText="Add an account first from the Accounts tab."
      />
    </View>
  )
}

export async function invalidateLedger(
  queryClient: ReturnType<typeof useQueryClient>,
  spaceId: string,
) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['overview', spaceId] }),
    queryClient.invalidateQueries({ queryKey: ['transactions', spaceId] }),
    queryClient.invalidateQueries({ queryKey: ['transaction', spaceId] }),
    queryClient.invalidateQueries({ queryKey: ['accounts', spaceId] }),
    queryClient.invalidateQueries({ queryKey: ['assets', spaceId] }),
  ])
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  flex: { flex: 1 },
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
    gap: 13,
  },
  segmented: {
    flexDirection: 'row',
    padding: 2,
    gap: 2,
    borderRadius: radius.control,
    backgroundColor: colors.surfaceMuted,
  },
  segment: {
    flex: 1,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 4,
  },
  segmentActive: {
    backgroundColor: colors.carbon900,
  },
  segmentText: {
    fontFamily: fonts.sansBold,
    fontSize: 11.5,
    color: colors.inkSoft,
  },
  segmentTextActive: {
    color: colors.signal,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontFamily: fonts.sansBold,
    fontSize: 9.5,
    lineHeight: 12,
    letterSpacing: 0.75,
    textTransform: 'uppercase',
    color: colors.inkSoft,
  },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 62,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  currencyChip: {
    height: 24,
    paddingHorizontal: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.chip,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceSoft,
  },
  currencyChipText: {
    fontFamily: fonts.sansBold,
    fontSize: 9.5,
    letterSpacing: 0.7,
    color: colors.inkSoft,
  },
  amountInput: {
    flex: 1,
    paddingVertical: 8,
    fontFamily: fonts.figureSemiBold,
    fontSize: 30,
    letterSpacing: -0.9,
    color: colors.ink,
  },
  selectField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    minHeight: 54,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  emptyGlyph: {
    width: 30,
    height: 30,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceSoft,
  },
  selectText: {
    flex: 1,
    minWidth: 0,
  },
  selectTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 12.5,
    color: colors.ink,
  },
  selectSub: {
    marginTop: 2,
    fontFamily: fonts.sans,
    fontSize: 9.5,
    color: colors.inkSoft,
  },
  input: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    fontFamily: fonts.sans,
    fontSize: 13,
    color: colors.ink,
  },
  noteInput: {
    minHeight: 76,
    textAlignVertical: 'top',
  },
  fieldErrorBorder: {
    borderColor: colors.danger600,
  },
  errorText: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.danger700,
  },
  helper: {
    fontFamily: fonts.sans,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.inkSoft,
  },
  helpNote: {
    fontFamily: fonts.sans,
    fontSize: 10.5,
    lineHeight: 15.5,
    color: colors.inkSoft,
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.surfaceSoft,
  },
})
