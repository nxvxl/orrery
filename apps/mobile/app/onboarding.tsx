import { useMemo, useState } from 'react'
import { Redirect, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BrandMark } from '@/components/BrandMark'
import { OfflineBanner } from '@/components/OfflineBanner'
import { Button, ErrorBanner, PaperView, sharedStyles } from '@/components/ui'
import { messageForApiError } from '@/lib/errors'
import { CURRENCIES, deviceTimezone, timezoneOptionsFor } from '@/lib/spaceOptions'
import { useSession } from '@/session/session-context'
import { colors, fonts, radius, spacing } from '@/theme/tokens'

export default function OnboardingScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { status, activeSpace, completeOnboarding } = useSession()
  const detectedTimezone = useMemo(deviceTimezone, [])
  const timezoneOptions = useMemo(
    () => timezoneOptionsFor(detectedTimezone),
    [detectedTimezone],
  )

  const [currency, setCurrency] = useState(activeSpace?.base_currency ?? 'USD')
  const [timezone, setTimezone] = useState(activeSpace?.timezone ?? detectedTimezone)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (status === 'loading') {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.ink} />
      </View>
    )
  }
  if (status === 'unauthenticated') return <Redirect href="/sign-in" />
  if (!activeSpace) {
    return (
      <PaperView>
        <StatusBar style="dark" />
        <View style={[styles.loading, { padding: spacing.xl }]}>
          <ErrorBanner message="No space is available to set up. Return to sign in and try again." />
        </View>
      </PaperView>
    )
  }
  if (activeSpace.onboarding_complete) return <Redirect href="/" />

  async function handleSubmit() {
    if (submitting) return
    setSubmitting(true)
    setError('')
    try {
      await completeOnboarding({ base_currency: currency, timezone })
      router.replace('/')
    } catch (caught) {
      setError(messageForApiError(caught, 'Could not finish setup. Check your connection and try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <PaperView>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={[sharedStyles.scrollContent, { paddingTop: insets.top + 16 }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topRow}>
          <View style={styles.brandRow}>
            <BrandMark size={28} />
            <Text style={styles.brandName}>Orrery</Text>
          </View>
          <View style={styles.stepChip}>
            <Text style={styles.stepChipText}>STEP 1 OF 1</Text>
          </View>
        </View>

        <OfflineBanner />

        <Text style={styles.title}>Set up your{'\n'}Personal space</Text>
        <Text style={styles.copy}>
          Choose the base currency and timezone for your default space. Every amount in this
          space uses this currency.
        </Text>

        <ErrorBanner message={error} />

        <View style={styles.section}>
          <Text style={styles.label}>Base currency</Text>
          <View style={styles.chipWrap}>
            {CURRENCIES.map((item) => {
              const selected = currency === item.code
              return (
                <Pressable
                  key={item.code}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setCurrency(item.code)}
                  style={[styles.choiceChip, selected && styles.choiceChipSelected]}
                >
                  <Text style={[styles.choiceCode, selected && styles.choiceTextSelected]}>
                    {item.code}
                  </Text>
                  <Text style={[styles.choiceName, selected && styles.choiceTextSelected]}>
                    {item.name}
                  </Text>
                </Pressable>
              )
            })}
          </View>
          <Text style={styles.helper}>
            One currency per space. Changeable until you add an account or asset.
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Timezone</Text>
          <View style={styles.chipWrap}>
            {timezoneOptions.map((item) => {
              const selected = timezone === item.value
              return (
                <Pressable
                  key={item.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setTimezone(item.value)}
                  style={[styles.choiceChip, selected && styles.choiceChipSelected]}
                >
                  <Text style={[styles.choiceName, selected && styles.choiceTextSelected]}>
                    {item.label}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        </View>

        <View style={styles.seedNote}>
          <Text style={styles.seedStrong}>15 default categories are ready.</Text>
          <Text style={styles.seedBody}>
            Salary, Groceries, Housing, Transport and more. You can rename, archive, or add your
            own later.
          </Text>
        </View>

        <Button
          title="Finish setup"
          onPress={() => void handleSubmit()}
          loading={submitting}
          style={styles.submit}
        />
        <Text style={[styles.helper, { marginTop: 10 }]}>
          You can create more spaces later, each with its own currency and books.
        </Text>
      </ScrollView>
    </PaperView>
  )
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.canvas,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 22,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandName: {
    fontFamily: fonts.sansBold,
    fontSize: 16,
    letterSpacing: -0.7,
    color: colors.ink,
  },
  stepChip: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: radius.chip,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  stepChipText: {
    fontFamily: fonts.sansBold,
    fontSize: 8.5,
    letterSpacing: 0.6,
    color: colors.inkSoft,
  },
  title: {
    fontFamily: fonts.sansBold,
    fontSize: 27,
    lineHeight: 28,
    letterSpacing: -1.2,
    color: colors.ink,
  },
  copy: {
    marginTop: 8,
    fontFamily: fonts.sans,
    fontSize: 12,
    lineHeight: 18.5,
    color: colors.inkSoft,
  },
  section: {
    marginTop: 18,
    gap: 7,
  },
  label: {
    fontFamily: fonts.sansBold,
    fontSize: 9.5,
    lineHeight: 12,
    letterSpacing: 0.75,
    textTransform: 'uppercase',
    color: colors.inkSoft,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  choiceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 8,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  choiceChipSelected: {
    borderColor: colors.ink,
    backgroundColor: colors.carbon900,
  },
  choiceCode: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    color: colors.ink,
  },
  choiceName: {
    fontFamily: fonts.sansMedium,
    fontSize: 10.5,
    color: colors.inkSoft,
  },
  choiceTextSelected: {
    color: colors.signal,
  },
  helper: {
    fontFamily: fonts.sans,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.inkSoft,
  },
  seedNote: {
    marginTop: 18,
    padding: 12,
    gap: 3,
    borderRadius: radius.panel,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceSoft,
  },
  seedStrong: {
    fontFamily: fonts.sansBold,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.ink,
  },
  seedBody: {
    fontFamily: fonts.sans,
    fontSize: 10.5,
    lineHeight: 15.5,
    color: colors.inkSoft,
  },
  submit: {
    marginTop: 16,
  },
})
