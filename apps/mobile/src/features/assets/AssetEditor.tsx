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
import { ApiError, type Account, type AssetClass } from '@orrery/api-client'
import { AccountGlyph, AssetGlyph } from '@/components/Glyphs'
import { PaperBackground } from '@/components/PaperBackground'
import { SelectionModal, type SelectionOption } from '@/components/SelectionModal'
import { StackHeader } from '@/components/StackHeader'
import { Button, ErrorBanner } from '@/components/ui'
import { api } from '@/lib/api'
import { messageForApiError } from '@/lib/errors'
import {
  formatAmountInput,
  formatMoney,
  parseAmount,
  todayInTimeZone,
} from '@/lib/format'
import { useSession } from '@/session/session-context'
import { accountTypeTones, assetClassTones, colors, fonts, radius, spacing } from '@/theme/tokens'

const ASSET_CLASSES: AssetClass[] = [
  'gold',
  'silver',
  'stocks',
  'bonds',
  'property',
  'vehicle',
  'other',
]
const QUANTITY_PATTERN = /^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,8})?$/
const NO_ACCOUNT = 'none'

function selectedSourceAccount(
  sourceKey: string,
  accounts: Account[],
): Account | undefined {
  if (sourceKey === NO_ACCOUNT) return undefined
  return accounts.find((account) => account.id === sourceKey)
}

export function AssetEditor({ assetId }: { assetId?: string }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const insets = useSafeAreaInsets()
  const { activeSpace } = useSession()
  const spaceId = activeSpace?.id
  const currency = activeSpace?.base_currency ?? 'USD'
  const isEditing = Boolean(assetId)

  const assetsQuery = useQuery({
    queryKey: ['assets', spaceId],
    enabled: Boolean(spaceId),
    queryFn: () => {
      if (!spaceId) throw new Error('No active space')
      return api.listAssets(spaceId)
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

  const existing = assetsQuery.data?.assets.find((asset) => asset.id === assetId)
  const accounts = useMemo(() => accountsQuery.data?.accounts ?? [], [accountsQuery.data])

  const [name, setName] = useState('')
  const [assetClass, setAssetClass] = useState<AssetClass>('gold')
  const [priceText, setPriceText] = useState('')
  const [purchaseDate, setPurchaseDate] = useState(() =>
    todayInTimeZone(activeSpace?.timezone),
  )
  const [quantity, setQuantity] = useState('')
  const [unit, setUnit] = useState('')
  const [sourceKey, setSourceKey] = useState(NO_ACCOUNT)
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [accountPickerOpen, setAccountPickerOpen] = useState(false)
  const initialized = useRef(false)

  useEffect(() => {
    if (isEditing && existing && !initialized.current) {
      initialized.current = true
      setName(existing.name)
      setAssetClass(existing.class)
      setPriceText(formatAmountInput(existing.purchase_price_minor, currency))
      setPurchaseDate(existing.purchase_date)
      setQuantity(existing.quantity ?? '')
      setUnit(existing.unit ?? '')
      setSourceKey(existing.source_account_id ?? NO_ACCOUNT)
      setNote(existing.note ?? '')
    }
  }, [currency, existing, isEditing])

  const selectableAccounts = useMemo(() => {
    const active = accounts.filter((account) => !account.archived_at)
    const keepId = existing?.source_account_id ?? null
    const retained = keepId
      ? accounts.filter((account) => account.archived_at && account.id === keepId)
      : []
    return [...active, ...retained]
  }, [accounts, existing?.source_account_id])

  const accountOptions: SelectionOption[] = [
    {
      value: NO_ACCOUNT,
      label: 'No funding account',
      sub: 'Does not change any account balance',
    },
    ...selectableAccounts.map((account) => ({
      value: account.id,
      label: account.name,
      sub: `${accountTypeTones[account.type]?.label ?? 'Account'} · ${formatMoney(account.current_balance_minor, currency)}${account.archived_at ? ' · Archived' : ''}`,
    })),
  ]
  const sourceAccount = selectedSourceAccount(sourceKey, accounts)

  async function invalidateAssetQueries() {
    if (!spaceId) return
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['assets', spaceId] }),
      queryClient.invalidateQueries({ queryKey: ['overview', spaceId] }),
      queryClient.invalidateQueries({ queryKey: ['accounts', spaceId] }),
    ])
  }

  function goBackToAssets() {
    if (router.canGoBack()) router.back()
    else router.replace('/assets')
  }

  async function handleSubmit() {
    if (submitting || !spaceId) return
    const nextErrors: Record<string, string> = {}
    const trimmedName = name.trim()
    if (!trimmedName) nextErrors.name = 'Enter an asset name.'
    else if (trimmedName.length > 100) nextErrors.name = 'Name must be at most 100 characters.'

    const parsedPrice = parseAmount(priceText, currency, { allowZero: true })
    if (!parsedPrice.ok) nextErrors.purchase_price_minor = parsedPrice.error

    const trimmedDate = purchaseDate.trim()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
      nextErrors.purchase_date = 'Use YYYY-MM-DD, like 2026-12-29.'
    }

    const trimmedQuantity = quantity.trim()
    if (trimmedQuantity) {
      if (!QUANTITY_PATTERN.test(trimmedQuantity) || !/[1-9]/.test(trimmedQuantity)) {
        nextErrors.quantity = 'Use a positive decimal with at most 8 fractional digits.'
      }
    }
    const trimmedUnit = unit.trim()
    if (trimmedUnit.length > 20) nextErrors.unit = 'Unit must be at most 20 characters.'
    else if (trimmedQuantity && !trimmedUnit) {
      nextErrors.unit = 'Unit is required when quantity is provided.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    const sourceAccountId = sourceKey === NO_ACCOUNT ? null : sourceKey
    const input = {
      name: trimmedName,
      class: assetClass,
      purchase_price_minor: parsedPrice.ok ? parsedPrice.minor : 0,
      purchase_date: trimmedDate,
      quantity: trimmedQuantity || null,
      unit: trimmedUnit || null,
      source_account_id: sourceAccountId,
      note: note.trim() || null,
    }

    setSubmitting(true)
    setErrors({})
    setFormError('')
    try {
      if (assetId) {
        await api.updateAsset(spaceId, assetId, input)
      } else {
        await api.createAsset(spaceId, input)
      }
      await invalidateAssetQueries()
      goBackToAssets()
    } catch (caught) {
      if (caught instanceof ApiError) {
        const fieldErrors: Record<string, string> = {}
        for (const detail of caught.details) fieldErrors[detail.field] = detail.message
        setErrors(fieldErrors)
        setFormError(
          caught.code === 'network_error'
            ? messageForApiError(caught, 'Could not save this purchase.')
            : caught.message,
        )
      } else {
        setFormError('Could not save this purchase. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  async function performDelete() {
    if (!spaceId || !assetId || deleting) return
    setDeleting(true)
    setFormError('')
    try {
      await api.deleteAsset(spaceId, assetId)
      await invalidateAssetQueries()
      goBackToAssets()
    } catch (caught) {
      setFormError(messageForApiError(caught, 'Could not delete this purchase.'))
    } finally {
      setDeleting(false)
    }
  }

  function confirmDelete() {
    if (!existing) return
    const linked = existing.source_account_id
      ? accounts.find((account) => account.id === existing.source_account_id)
      : undefined
    const message = linked
      ? `Delete “${existing.name}”? ${linked.name} will be credited ${formatMoney(existing.purchase_price_minor, currency)} and asset totals and net worth will update.`
      : `Delete “${existing.name}”? Asset totals and net worth will update.`
    Alert.alert('Delete purchase?', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void performDelete() },
    ])
  }

  const loadingExisting = isEditing && (assetsQuery.isLoading || accountsQuery.isLoading)
  const missingExisting = isEditing && assetsQuery.isSuccess && !existing

  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StackHeader
        title={isEditing ? 'Edit purchase' : 'Record a purchase'}
        subtitle={`${activeSpace?.name ?? 'Space'} · ${currency}`}
        close={!isEditing}
        onBack={goBackToAssets}
      />

      {loadingExisting ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.ink} />
          <Text style={styles.muted}>Loading purchase…</Text>
        </View>
      ) : missingExisting ? (
        <View style={styles.center}>
          <ErrorBanner message="This asset purchase could not be found. It may have been deleted." />
          <Button
            title="Back to assets"
            variant="secondary"
            onPress={() => router.replace('/assets')}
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
              <Text style={styles.label}>Asset name</Text>
              <TextInput
                value={name}
                onChangeText={(value) => {
                  setName(value)
                  if (errors.name) setErrors((current) => ({ ...current, name: '' }))
                }}
                placeholder="e.g. Antam gold bar"
                placeholderTextColor={colors.inkFaint}
                maxLength={100}
                style={[styles.input, errors.name && styles.fieldErrorBorder]}
              />
              {errors.name ? <Text style={styles.errorText}>• {errors.name}</Text> : null}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Class</Text>
              <View style={styles.classGrid}>
                {ASSET_CLASSES.map((option) => {
                  const active = assetClass === option
                  const tone = assetClassTones[option]
                  return (
                    <Pressable
                      key={option}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => setAssetClass(option)}
                      style={[
                        styles.classChip,
                        active && styles.classChipActive,
                        errors.class && styles.fieldErrorBorder,
                      ]}
                    >
                      <AssetGlyph assetClass={option} size={26} />
                      <Text style={styles.classChipText} numberOfLines={1}>
                        {tone.label}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
              {errors.class ? <Text style={styles.errorText}>• {errors.class}</Text> : null}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Purchase price (total paid)</Text>
              <View
                style={[styles.amountBox, errors.purchase_price_minor && styles.fieldErrorBorder]}
              >
                <View style={styles.currencyChip}>
                  <Text style={styles.currencyChipText}>{currency}</Text>
                </View>
                <TextInput
                  value={priceText}
                  onChangeText={(value) => {
                    setPriceText(value)
                    if (errors.purchase_price_minor) {
                      setErrors((current) => ({ ...current, purchase_price_minor: '' }))
                    }
                  }}
                  placeholder="0.00"
                  placeholderTextColor={colors.inkFaint}
                  keyboardType="decimal-pad"
                  style={styles.amountInput}
                  accessibilityLabel="Purchase price"
                />
              </View>
              {errors.purchase_price_minor ? (
                <Text style={styles.errorText}>• {errors.purchase_price_minor}</Text>
              ) : null}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Purchase date</Text>
              <TextInput
                value={purchaseDate}
                onChangeText={(value) => {
                  setPurchaseDate(value)
                  if (errors.purchase_date) {
                    setErrors((current) => ({ ...current, purchase_date: '' }))
                  }
                }}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.inkFaint}
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.input, errors.purchase_date && styles.fieldErrorBorder]}
              />
              {errors.purchase_date ? (
                <Text style={styles.errorText}>• {errors.purchase_date}</Text>
              ) : null}
            </View>

            <View style={styles.twoCols}>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={styles.label}>Quantity (optional)</Text>
                <TextInput
                  value={quantity}
                  onChangeText={(value) => {
                    setQuantity(value)
                    if (errors.quantity) setErrors((current) => ({ ...current, quantity: '' }))
                  }}
                  placeholder="e.g. 10"
                  placeholderTextColor={colors.inkFaint}
                  keyboardType="decimal-pad"
                  style={[styles.input, errors.quantity && styles.fieldErrorBorder]}
                />
                {errors.quantity ? (
                  <Text style={styles.errorText}>• {errors.quantity}</Text>
                ) : null}
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={styles.label}>Unit (optional)</Text>
                <TextInput
                  value={unit}
                  onChangeText={(value) => {
                    setUnit(value)
                    if (errors.unit) setErrors((current) => ({ ...current, unit: '' }))
                  }}
                  placeholder="e.g. gram"
                  placeholderTextColor={colors.inkFaint}
                  maxLength={20}
                  style={[styles.input, errors.unit && styles.fieldErrorBorder]}
                />
                {errors.unit ? <Text style={styles.errorText}>• {errors.unit}</Text> : null}
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Paid from</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setAccountPickerOpen(true)}
                style={[styles.selectField, errors.source_account_id && styles.fieldErrorBorder]}
              >
                {sourceAccount ? (
                  <AccountGlyph type={sourceAccount.type} size={30} />
                ) : (
                  <View style={styles.emptyGlyph} />
                )}
                <View style={styles.selectTextWrap}>
                  <Text style={styles.selectTitle} numberOfLines={1}>
                    {sourceAccount?.name ?? 'No funding account'}
                  </Text>
                  <Text style={styles.selectSub} numberOfLines={1}>
                    {sourceAccount
                      ? `${formatMoney(sourceAccount.current_balance_minor, currency)}${sourceAccount.archived_at ? ' · Archived' : ''}`
                      : 'Just add the asset'}
                  </Text>
                </View>
                <ChevronDown color={colors.inkFaint} size={16} />
              </Pressable>
              {errors.source_account_id ? (
                <Text style={styles.errorText}>• {errors.source_account_id}</Text>
              ) : null}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Note (optional)</Text>
              <TextInput
                value={note}
                onChangeText={(value) => {
                  setNote(value)
                  if (errors.note) setErrors((current) => ({ ...current, note: '' }))
                }}
                placeholder="e.g. Certified fine gold, bought at the mint counter"
                placeholderTextColor={colors.inkFaint}
                multiline
                maxLength={500}
                style={[styles.input, styles.noteInput, errors.note && styles.fieldErrorBorder]}
              />
              {errors.note ? <Text style={styles.errorText}>• {errors.note}</Text> : null}
            </View>

            {isEditing ? (
              <Button
                title="Delete purchase"
                variant="dangerSoft"
                loading={deleting}
                onPress={confirmDelete}
                leftIcon={<Trash2 color={colors.ink} size={16} strokeWidth={2} />}
              />
            ) : null}
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
            <Button
              title={isEditing ? 'Save changes' : 'Save purchase'}
              onPress={() => void handleSubmit()}
              loading={submitting}
              disabled={deleting}
            />
          </View>
        </KeyboardAvoidingView>
      )}

      <SelectionModal
        visible={accountPickerOpen}
        title="Paid from"
        options={accountOptions}
        selected={sourceKey}
        onClose={() => setAccountPickerOpen(false)}
        onSelect={(value) => {
          setSourceKey(value)
          if (errors.source_account_id) {
            setErrors((current) => ({ ...current, source_account_id: '' }))
          }
        }}
        emptyText="No accounts yet."
      />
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
    gap: 13,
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
    lineHeight: 15.5,
    color: colors.inkSoft,
  },
  classGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  classChip: {
    width: '48.5%',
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
  classChipActive: {
    borderColor: colors.ink,
    backgroundColor: colors.surfaceSoft,
  },
  classChipText: {
    fontFamily: fonts.sansBold,
    fontSize: 10.5,
    color: colors.ink,
  },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 58,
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
  twoCols: {
    flexDirection: 'row',
    gap: 9,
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
  selectTextWrap: {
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
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.surfaceSoft,
  },
})
