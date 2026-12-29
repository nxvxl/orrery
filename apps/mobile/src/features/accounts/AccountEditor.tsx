import { useEffect, useRef, useState } from 'react'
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
import { Archive, ArchiveRestore, Trash2 } from 'lucide-react-native'
import { ApiError, type AccountType } from '@orrery/api-client'
import { AccountGlyph } from '@/components/Glyphs'
import { PaperBackground } from '@/components/PaperBackground'
import { StackHeader } from '@/components/StackHeader'
import { Button, ErrorBanner } from '@/components/ui'
import { api } from '@/lib/api'
import { messageForApiError } from '@/lib/errors'
import { formatAmountInput, formatMoney, parseAmount } from '@/lib/format'
import { useSession } from '@/session/session-context'
import { accountTypeTones, colors, fonts, radius, spacing } from '@/theme/tokens'

const ACCOUNT_TYPES: AccountType[] = ['bank', 'ewallet', 'cash', 'credit_card', 'other']

export function AccountEditor({ accountId }: { accountId?: string }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const insets = useSafeAreaInsets()
  const { activeSpace } = useSession()
  const spaceId = activeSpace?.id
  const currency = activeSpace?.base_currency ?? 'USD'
  const isEditing = Boolean(accountId)

  const accountsQuery = useQuery({
    queryKey: ['accounts', spaceId],
    enabled: Boolean(spaceId),
    queryFn: () => {
      if (!spaceId) throw new Error('No active space')
      return api.listAccounts(spaceId, true)
    },
  })
  const existing = accountsQuery.data?.accounts.find((account) => account.id === accountId)

  const [name, setName] = useState('')
  const [type, setType] = useState<AccountType>('bank')
  const [openingText, setOpeningText] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [busyAction, setBusyAction] = useState<'archive' | 'delete' | null>(null)
  const initialized = useRef(false)

  useEffect(() => {
    if (isEditing && existing && !initialized.current) {
      initialized.current = true
      setName(existing.name)
      setType(existing.type)
      setOpeningText(formatAmountInput(existing.opening_balance_minor, currency))
    }
  }, [currency, existing, isEditing])

  async function invalidateAccounts() {
    if (!spaceId) return
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['accounts', spaceId] }),
      queryClient.invalidateQueries({ queryKey: ['overview', spaceId] }),
    ])
  }

  async function handleSubmit() {
    if (submitting || !spaceId) return
    const nextErrors: Record<string, string> = {}
    const trimmedName = name.trim()
    if (!trimmedName) nextErrors.name = 'Enter an account name.'
    else if (trimmedName.length > 80) nextErrors.name = 'Name must be at most 80 characters.'

    let openingMinor = 0
    if (openingText.trim() !== '') {
      const parsed = parseAmount(openingText, currency, { allowNegative: true, allowZero: true })
      if (!parsed.ok) nextErrors.opening_balance_minor = parsed.error
      else openingMinor = parsed.minor
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setSubmitting(true)
    setErrors({})
    setFormError('')
    try {
      if (accountId) {
        await api.updateAccount(spaceId, accountId, {
          name: trimmedName,
          type,
          opening_balance_minor: openingMinor,
        })
      } else {
        await api.createAccount(spaceId, {
          name: trimmedName,
          type,
          opening_balance_minor: openingMinor,
        })
      }
      await invalidateAccounts()
      if (router.canGoBack()) router.back()
      else router.replace('/accounts')
    } catch (caught) {
      if (caught instanceof ApiError) {
        const fieldErrors: Record<string, string> = {}
        for (const detail of caught.details) fieldErrors[detail.field] = detail.message
        setErrors(fieldErrors)
        setFormError(
          caught.code === 'network_error'
            ? messageForApiError(caught, 'Could not save this account.')
            : caught.message,
        )
      } else {
        setFormError('Could not save this account. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  async function handleArchive() {
    if (!spaceId || !accountId || !existing || busyAction) return
    const nextArchived = !existing.archived_at
    setBusyAction('archive')
    setFormError('')
    try {
      await api.setAccountArchived(spaceId, accountId, nextArchived)
      await invalidateAccounts()
    } catch (caught) {
      setFormError(messageForApiError(caught, 'Could not update this account.'))
    } finally {
      setBusyAction(null)
    }
  }

  async function performDelete() {
    if (!spaceId || !accountId || busyAction) return
    setBusyAction('delete')
    setFormError('')
    try {
      await api.deleteAccount(spaceId, accountId)
      await invalidateAccounts()
      if (router.canGoBack()) router.back()
      else router.replace('/accounts')
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'account_has_activity') {
        setFormError('This account has recorded activity, so it cannot be deleted. Archive it instead to keep its history.')
      } else {
        setFormError(messageForApiError(caught, 'Could not delete this account.'))
      }
    } finally {
      setBusyAction(null)
    }
  }

  function confirmDelete() {
    if (!existing) return
    Alert.alert(
      'Delete account?',
      `Delete “${existing.name}”? This is only allowed when the account has no transactions, transfers, or funded asset purchases.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void performDelete() },
      ],
    )
  }

  const loadingExisting = isEditing && accountsQuery.isLoading
  const missingExisting = isEditing && accountsQuery.isSuccess && !existing

  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StackHeader
        title={isEditing ? 'Edit account' : 'Add account'}
        subtitle={`${activeSpace?.name ?? 'Space'} · ${currency}`}
        close={!isEditing}
        onBack={() => {
          if (router.canGoBack()) router.back()
          else router.replace('/accounts')
        }}
      />

      {loadingExisting ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.ink} />
          <Text style={styles.muted}>Loading account…</Text>
        </View>
      ) : missingExisting ? (
        <View style={styles.center}>
          <ErrorBanner message="This account could not be found. It may have been deleted." />
          <Button
            title="Back to accounts"
            variant="secondary"
            onPress={() => router.replace('/accounts')}
            style={{ marginTop: 10, alignSelf: 'stretch' }}
          />
        </View>
      ) : (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <ErrorBanner message={formError} />

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Account name</Text>
              <TextInput
                value={name}
                onChangeText={(value) => {
                  setName(value)
                  if (errors.name) setErrors((current) => ({ ...current, name: '' }))
                }}
                placeholder="e.g. Main Bank"
                placeholderTextColor={colors.inkFaint}
                style={[styles.input, errors.name && styles.fieldErrorBorder]}
                maxLength={80}
              />
              {errors.name ? <Text style={styles.errorText}>• {errors.name}</Text> : null}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Type</Text>
              <View style={styles.typeGrid}>
                {ACCOUNT_TYPES.map((option) => {
                  const active = type === option
                  const tone = accountTypeTones[option]
                  return (
                    <Pressable
                      key={option}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => setType(option)}
                      style={[
                        styles.typeChip,
                        active && styles.typeChipActive,
                        errors.type && styles.fieldErrorBorder,
                      ]}
                    >
                      <AccountGlyph type={option} size={26} />
                      <Text
                        style={[styles.typeChipText, active && styles.typeChipTextActive]}
                        numberOfLines={1}
                      >
                        {tone.label.replace(' account', '')}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
              {errors.type ? <Text style={styles.errorText}>• {errors.type}</Text> : null}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Opening balance</Text>
              <View style={[styles.amountBox, errors.opening_balance_minor && styles.fieldErrorBorder]}>
                <View style={styles.currencyChip}>
                  <Text style={styles.currencyChipText}>{currency}</Text>
                </View>
                <TextInput
                  value={openingText}
                  onChangeText={(value) => {
                    setOpeningText(value)
                    if (errors.opening_balance_minor) {
                      setErrors((current) => ({ ...current, opening_balance_minor: '' }))
                    }
                  }}
                  placeholder="0.00"
                  placeholderTextColor={colors.inkFaint}
                  keyboardType="decimal-pad"
                  style={styles.amountInput}
                />
              </View>
              {errors.opening_balance_minor ? (
                <Text style={styles.errorText}>• {errors.opening_balance_minor}</Text>
              ) : (
                <Text style={styles.helper}>
                  Negative balances are allowed, for example a credit card amount owed. Balances
                  are never edited directly after creation; edit this opening balance instead.
                </Text>
              )}
            </View>

            {existing ? (
              <View style={styles.balanceNote}>
                <Text style={styles.balanceLabel}>CURRENT DERIVED BALANCE</Text>
                <Text style={styles.balanceFigure}>
                  {formatMoney(existing.current_balance_minor, currency)}
                </Text>
              </View>
            ) : null}

            {existing ? (
              <View style={styles.manageActions}>
                <Button
                  title={existing.archived_at ? 'Unarchive account' : 'Archive account'}
                  variant="secondary"
                  loading={busyAction === 'archive'}
                  onPress={() => void handleArchive()}
                  leftIcon={
                    existing.archived_at ? (
                      <ArchiveRestore color={colors.ink} size={16} strokeWidth={2} />
                    ) : (
                      <Archive color={colors.ink} size={16} strokeWidth={2} />
                    )
                  }
                />
                <Button
                  title="Delete account"
                  variant="dangerSoft"
                  loading={busyAction === 'delete'}
                  onPress={confirmDelete}
                  leftIcon={<Trash2 color={colors.ink} size={16} strokeWidth={2} />}
                />
                <Text style={styles.helper}>
                  Archived accounts leave pickers for new entries but remain in totals and net
                  worth. Accounts with activity cannot be deleted, only archived.
                </Text>
              </View>
            ) : null}
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
            <Button
              title={isEditing ? 'Save changes' : 'Add account'}
              onPress={() => void handleSubmit()}
              loading={submitting}
            />
          </View>
        </KeyboardAvoidingView>
      )}
    </View>
  )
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
    gap: 14,
    paddingBottom: spacing.xl,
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
    lineHeight: 15.5,
    color: colors.inkSoft,
  },
  typeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  typeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  typeChipActive: {
    borderColor: colors.ink,
    backgroundColor: colors.surfaceSoft,
  },
  typeChipText: {
    fontFamily: fonts.sansBold,
    fontSize: 10.5,
    color: colors.inkSoft,
  },
  typeChipTextActive: {
    color: colors.ink,
  },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 56,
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
    fontSize: 27,
    letterSpacing: -0.8,
    color: colors.ink,
  },
  balanceNote: {
    padding: 12,
    gap: 4,
    borderRadius: radius.panel,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceSoft,
  },
  balanceLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 8.5,
    letterSpacing: 1.1,
    color: colors.inkFaint,
  },
  balanceFigure: {
    fontFamily: fonts.figureSemiBold,
    fontSize: 24,
    lineHeight: 26,
    letterSpacing: -0.8,
    color: colors.ink,
  },
  manageActions: {
    gap: 8,
    marginTop: 4,
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.surfaceSoft,
  },
})
