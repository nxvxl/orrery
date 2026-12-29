import { useMemo, useState } from 'react'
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
import { useQuery } from '@tanstack/react-query'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ChevronDown, Lock, Trash2 } from 'lucide-react-native'
import { ApiError } from '@orrery/api-client'
import { PaperBackground } from '@/components/PaperBackground'
import { SelectionModal, type SelectionOption } from '@/components/SelectionModal'
import { StackHeader } from '@/components/StackHeader'
import { Button, ErrorBanner } from '@/components/ui'
import { api } from '@/lib/api'
import { messageForApiError } from '@/lib/errors'
import { CURRENCIES, deviceTimezone, timezoneLabel, timezoneOptionsFor } from '@/lib/spaceOptions'
import { useSession } from '@/session/session-context'
import { colors, fonts, radius, spacing } from '@/theme/tokens'

type Picker = 'currency' | 'timezone' | null

export default function EditSpaceScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { activeSpace, updateSpace, deleteSpace } = useSession()
  const spaceId = activeSpace?.id
  const isOwner = activeSpace?.role === 'owner'

  const accountsQuery = useQuery({
    queryKey: ['accounts', spaceId],
    enabled: Boolean(spaceId && isOwner),
    queryFn: () => {
      if (!spaceId) throw new Error('No active space')
      return api.listAccounts(spaceId, true)
    },
  })
  const assetsQuery = useQuery({
    queryKey: ['assets', spaceId],
    enabled: Boolean(spaceId && isOwner),
    queryFn: () => {
      if (!spaceId) throw new Error('No active space')
      return api.listAssets(spaceId)
    },
  })

  const [name, setName] = useState(activeSpace?.name ?? '')
  const [currency, setCurrency] = useState(activeSpace?.base_currency ?? 'USD')
  const [timezone, setTimezone] = useState(
    activeSpace?.timezone ?? deviceTimezone(),
  )
  const detectedTimezone = useMemo(deviceTimezone, [])
  const timezoneOptions = useMemo(
    () => timezoneOptionsFor(timezone ?? detectedTimezone),
    [detectedTimezone, timezone],
  )
  const [picker, setPicker] = useState<Picker>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const currencyOptions: SelectionOption[] = CURRENCIES.map((item) => ({
    value: item.code,
    label: `${item.code} — ${item.name}`,
  }))
  const timezoneChoices: SelectionOption[] = timezoneOptions.map((item) => ({
    value: item.value,
    label: item.label,
  }))

  if (!activeSpace) {
    return (
      <View style={styles.screen}>
        <PaperBackground />
        <StackHeader title="Space settings" onBack={() => router.replace('/')} />
        <View style={styles.center}>
          <ErrorBanner message="No active space is selected." />
        </View>
      </View>
    )
  }

  if (!isOwner) {
    return (
      <View style={styles.screen}>
        <PaperBackground />
        <StackHeader
          title="Space settings"
          subtitle={`${activeSpace.name} · ${activeSpace.role}`}
          onBack={() => {
            if (router.canGoBack()) router.back()
            else router.replace('/space-settings')
          }}
        />
        <View style={styles.center}>
          <Text style={styles.guardTitle}>Owner access required</Text>
          <Text style={styles.guardBody}>
            Only the owner of {activeSpace.name} can change its name, timezone, or base currency,
            or delete the space. You can still view members and settings.
          </Text>
          <Button
            title="Back to space settings"
            variant="secondary"
            onPress={() => {
              if (router.canGoBack()) router.back()
              else router.replace('/space-settings')
            }}
          />
        </View>
      </View>
    )
  }

  const lockCheckLoading =
    accountsQuery.isLoading || assetsQuery.isLoading
  const currencyLocked =
    (accountsQuery.data?.accounts.length ?? 0) > 0 ||
    (assetsQuery.data?.assets.length ?? 0) > 0

  async function handleSubmit() {
    if (submitting || !activeSpace) return
    const trimmed = name.trim()
    const nextErrors: Record<string, string> = {}
    if (!trimmed) nextErrors.name = 'Enter a space name.'
    else if (trimmed.length > 80) nextErrors.name = 'Name must be at most 80 characters.'
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setSubmitting(true)
    setErrors({})
    setFormError('')
    try {
      await updateSpace(activeSpace.id, {
        name: trimmed,
        timezone,
        ...(currency !== activeSpace.base_currency && !currencyLocked
          ? { base_currency: currency }
          : {}),
      })
      router.back()
    } catch (caught) {
      if (caught instanceof ApiError) {
        const fieldErrors: Record<string, string> = {}
        for (const detail of caught.details) fieldErrors[detail.field] = detail.message
        setErrors(fieldErrors)
        if (caught.code === 'base_currency_locked') {
          setFormError(
            'Base currency is locked once an account or asset exists. Name and timezone can still be changed.',
          )
        } else if (caught.code === 'network_error') {
          setFormError(messageForApiError(caught, 'Could not save space settings.'))
        } else {
          setFormError(caught.message)
        }
      } else {
        setFormError('Could not save space settings. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  async function performDelete() {
    if (!activeSpace || deleting) return
    setDeleting(true)
    setFormError('')
    try {
      await deleteSpace(activeSpace.id)
      router.replace('/')
    } catch (caught) {
      setFormError(messageForApiError(caught, 'Could not delete this space.'))
    } finally {
      setDeleting(false)
    }
  }

  function confirmDelete() {
    if (!activeSpace) return
    Alert.alert(
      `Delete “${activeSpace.name}”?`,
      'This permanently removes the space and all accounts, categories, transactions, assets, and memberships for every member. Everyone loses access immediately. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete space', style: 'destructive', onPress: () => void performDelete() },
      ],
    )
  }

  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StackHeader
        title="Space settings"
        subtitle={`${activeSpace.name} · owner`}
        onBack={() => {
          if (router.canGoBack()) router.back()
          else router.replace('/space-settings')
        }}
      />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <ErrorBanner message={formError} />

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Space name</Text>
            <TextInput
              value={name}
              onChangeText={(value) => {
                setName(value)
                if (errors.name) setErrors((current) => ({ ...current, name: '' }))
              }}
              placeholder="Space name"
              placeholderTextColor={colors.inkFaint}
              maxLength={80}
              style={[styles.input, errors.name && styles.fieldErrorBorder]}
            />
            {errors.name ? <Text style={styles.errorText}>• {errors.name}</Text> : null}
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Timezone</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setPicker('timezone')}
              style={[styles.selectField, errors.timezone && styles.fieldErrorBorder]}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.selectTitle} numberOfLines={1}>
                  {timezoneLabel(timezone)}
                </Text>
                <Text style={styles.selectSub} numberOfLines={1}>
                  {timezone}
                </Text>
              </View>
              <ChevronDown color={colors.inkFaint} size={16} />
            </Pressable>
            {errors.timezone ? <Text style={styles.errorText}>• {errors.timezone}</Text> : null}
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Base currency</Text>
            <Pressable
              accessibilityRole="button"
              disabled={currencyLocked || lockCheckLoading}
              onPress={() => setPicker('currency')}
              style={[
                styles.selectField,
                (currencyLocked || lockCheckLoading) && styles.selectFieldLocked,
                errors.base_currency && styles.fieldErrorBorder,
              ]}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.selectTitle}>{currency}</Text>
                <Text style={styles.selectSub} numberOfLines={1}>
                  {currencyLocked
                    ? 'Locked — accounts or assets exist'
                    : lockCheckLoading
                      ? 'Checking whether the currency can change…'
                      : 'Can change until an account or asset exists'}
                </Text>
              </View>
              {currencyLocked ? (
                <Lock color={colors.inkFaint} size={15} />
              ) : lockCheckLoading ? (
                <ActivityIndicator color={colors.inkFaint} size="small" />
              ) : (
                <ChevronDown color={colors.inkFaint} size={16} />
              )}
            </Pressable>
            {errors.base_currency ? (
              <Text style={styles.errorText}>• {errors.base_currency}</Text>
            ) : null}
          </View>

          <View style={styles.dangerPanel}>
            <Text style={styles.dangerTitle}>Danger zone</Text>
            <Button
              title="Delete space"
              variant="dangerSoft"
              loading={deleting}
              disabled={submitting}
              onPress={confirmDelete}
              leftIcon={<Trash2 color={colors.ink} size={16} strokeWidth={2} />}
            />
          </View>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          <Button
            title="Save space settings"
            onPress={() => void handleSubmit()}
            loading={submitting}
            disabled={deleting}
          />
        </View>
      </KeyboardAvoidingView>

      <SelectionModal
        visible={picker === 'timezone'}
        title="Timezone"
        options={timezoneChoices}
        selected={timezone}
        onClose={() => setPicker(null)}
        onSelect={(value) => {
          setTimezone(value)
          if (errors.timezone) setErrors((current) => ({ ...current, timezone: '' }))
        }}
      />
      <SelectionModal
        visible={picker === 'currency'}
        title="Base currency"
        options={currencyOptions}
        selected={currency}
        onClose={() => setPicker(null)}
        onSelect={(value) => {
          setCurrency(value)
          if (errors.base_currency) {
            setErrors((current) => ({ ...current, base_currency: '' }))
          }
        }}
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
    justifyContent: 'center',
    padding: spacing.xl,
    gap: 10,
  },
  guardTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 20,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  guardBody: {
    fontFamily: fonts.sans,
    fontSize: 12,
    lineHeight: 18,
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
  selectField: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  selectFieldLocked: {
    backgroundColor: colors.surfaceSoft,
    borderColor: colors.line,
  },
  selectTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 13,
    color: colors.ink,
  },
  selectSub: {
    marginTop: 2,
    fontFamily: fonts.sans,
    fontSize: 10,
    color: colors.inkSoft,
  },
  identityNote: {
    padding: 12,
    gap: 4,
    borderRadius: radius.panel,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceSoft,
  },
  micro: {
    fontFamily: fonts.sansBold,
    fontSize: 8.5,
    letterSpacing: 1.1,
    color: colors.inkFaint,
  },
  dangerPanel: {
    padding: 12,
    gap: 8,
    borderRadius: radius.panel,
    borderWidth: 1,
    borderColor: colors.danger100,
    backgroundColor: colors.danger50,
  },
  dangerTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 14,
    letterSpacing: -0.3,
    color: colors.ink,
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.surfaceSoft,
  },
})
