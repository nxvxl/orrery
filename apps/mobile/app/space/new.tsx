import { useMemo, useState } from 'react'
import { Redirect, useRouter } from 'expo-router'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ChevronDown } from 'lucide-react-native'
import { ApiError } from '@orrery/api-client'
import { PaperBackground } from '@/components/PaperBackground'
import { SelectionModal, type SelectionOption } from '@/components/SelectionModal'
import { StackHeader } from '@/components/StackHeader'
import { Button, ErrorBanner } from '@/components/ui'
import { messageForApiError } from '@/lib/errors'
import {
  CURRENCIES,
  deviceTimezone,
  timezoneLabel,
  timezoneOptionsFor,
} from '@/lib/spaceOptions'
import { useSession } from '@/session/session-context'
import { colors, fonts, radius, spacing } from '@/theme/tokens'

type Picker = 'currency' | 'timezone' | null

export default function NewSpaceScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { status, spaces, createSpace, signOut } = useSession()
  const detectedTimezone = useMemo(deviceTimezone, [])
  const timezoneOptions = useMemo(
    () => timezoneOptionsFor(detectedTimezone),
    [detectedTimezone],
  )

  const [name, setName] = useState('')
  const [currency, setCurrency] = useState('USD')
  const [timezone, setTimezone] = useState(detectedTimezone)
  const [picker, setPicker] = useState<Picker>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const currencyOptions: SelectionOption[] = CURRENCIES.map((item) => ({
    value: item.code,
    label: `${item.code} — ${item.name}`,
  }))
  const timezoneChoices: SelectionOption[] = timezoneOptions.map((item) => ({
    value: item.value,
    label: item.label,
  }))

  if (status === 'loading') {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.ink} />
      </View>
    )
  }
  if (status === 'unauthenticated') return <Redirect href="/sign-in" />

  function goBack() {
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }

  async function handleSubmit() {
    if (submitting) return
    const trimmed = name.trim()
    if (!trimmed) {
      setErrors({ name: 'Enter a space name.' })
      return
    }
    if (trimmed.length > 80) {
      setErrors({ name: 'Name must be at most 80 characters.' })
      return
    }
    setSubmitting(true)
    setErrors({})
    setFormError('')
    try {
      await createSpace({ name: trimmed, base_currency: currency, timezone })
      router.replace('/')
    } catch (caught) {
      if (caught instanceof ApiError) {
        const fieldErrors: Record<string, string> = {}
        for (const detail of caught.details) fieldErrors[detail.field] = detail.message
        setErrors(fieldErrors)
        setFormError(
          caught.code === 'network_error'
            ? messageForApiError(caught, 'Could not create this space.')
            : caught.message,
        )
      } else {
        setFormError('Could not create this space. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StackHeader
        title="New space"
        subtitle="One ledger, its own currency"
        close
        onBack={goBack}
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
              placeholder="e.g. Side project"
              placeholderTextColor={colors.inkFaint}
              maxLength={80}
              style={[styles.input, errors.name && styles.fieldErrorBorder]}
            />
            {errors.name ? <Text style={styles.errorText}>• {errors.name}</Text> : null}
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Base currency</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setPicker('currency')}
              style={[styles.selectField, errors.base_currency && styles.fieldErrorBorder]}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.selectTitle}>{currency}</Text>
                <Text style={styles.selectSub} numberOfLines={1}>
                  {currencyOptions.find((item) => item.value === currency)?.label ?? currency}
                </Text>
              </View>
              <ChevronDown color={colors.inkFaint} size={16} />
            </Pressable>
            {errors.base_currency ? (
              <Text style={styles.errorText}>• {errors.base_currency}</Text>
            ) : null}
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

          <View style={styles.note}>
            <Text style={styles.noteStrong}>15 default categories are ready.</Text>
          </View>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          <Button
            title="Create space"
            onPress={() => void handleSubmit()}
            loading={submitting}
          />
          {spaces.length === 0 ? (
            <Button
              title="Sign out"
              variant="dangerSoft"
              onPress={() => {
                void (async () => {
                  await signOut()
                  router.replace('/sign-in')
                })()
              }}
            />
          ) : null}
        </View>
      </KeyboardAvoidingView>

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
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.canvas,
  },
  flex: { flex: 1 },
  content: {
    padding: spacing.lg,
    gap: 14,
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
  note: {
    padding: 12,
    gap: 4,
    borderRadius: radius.panel,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceSoft,
  },
  noteStrong: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    color: colors.ink,
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: 10,
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.surfaceSoft,
  },
})
