import { useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useState } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BrandMark } from '@/components/BrandMark'
import { OfflineBanner } from '@/components/OfflineBanner'
import { Button, ErrorBanner, PaperView, TextField, sharedStyles } from '@/components/ui'
import { ServerConnectionButton } from '@/components/ServerConnectionButton'
import { messageForApiError } from '@/lib/errors'
import { useSession } from '@/session/session-context'
import { colors, fonts } from '@/theme/tokens'

export default function RegisterScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { register } = useSession()
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    if (submitting) return
    if (!username.trim() || !password) {
      setError('Choose a username and password.')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      await register({
        username: username.trim(),
        password,
        ...(displayName.trim() ? { display_name: displayName.trim() } : {}),
      })
      router.replace('/')
    } catch (caught) {
      setError(messageForApiError(caught, 'Could not reach the Orrery API. Check your connection and try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <PaperView>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            sharedStyles.authScrollContent,
            { paddingTop: insets.top + 18, paddingBottom: 96 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <OfflineBanner />
          <View style={styles.brandRow}>
            <BrandMark size={38} />
            <View>
              <Text style={styles.wordmark}>Orrery</Text>
              <Text style={styles.wordmarkSub}>PRIVATE LEDGER</Text>
            </View>
          </View>

          <Text style={styles.headline}>Start your{'\n'}own orbit.</Text>
          <Text style={styles.copy}>
            Create a username and password. Orrery makes your default Personal space ready for
            your first entry.
          </Text>

          <View style={styles.form}>
            <View style={styles.segmented}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.replace('/sign-in')}
                style={styles.segment}
              >
                <Text style={styles.segmentText}>Sign in</Text>
              </Pressable>
              <View style={[styles.segment, styles.segmentActive]}>
                <Text style={styles.segmentActiveText}>Create account</Text>
              </View>
            </View>

            <ErrorBanner message={error} />

            <TextField
              testID="register-username"
              label="Username"
              value={username}
              onChangeText={setUsername}
              placeholder="e.g. alex"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username"
              textContentType="username"
              hint="3–30 characters: lowercase letters, digits, or underscores."
            />
            <TextField
              testID="register-display-name"
              label="Display name (optional)"
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="How your name appears to you"
              autoComplete="name"
              textContentType="name"
            />
            <TextField
              testID="register-password"
              label="Password"
              value={password}
              onChangeText={setPassword}
              placeholder="At least 12 characters"
              secureTextEntry
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              hint="Spaces are fine. No forced symbols or numbers."
              returnKeyType="go"
              onSubmitEditing={() => void handleSubmit()}
            />

            <Button
              testID="register-submit"
              title="Create account"
              onPress={() => void handleSubmit()}
              loading={submitting}
              style={styles.submit}
            />
          </View>

          <View style={styles.privacy}>
            <Text style={styles.privacyText}>
              No email is collected, and password recovery isn't available yet. Keep your
              password somewhere safe.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <ServerConnectionButton />
    </PaperView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  wordmark: {
    fontFamily: fonts.sansBold,
    fontSize: 21,
    lineHeight: 21,
    letterSpacing: -1,
    color: colors.ink,
  },
  wordmarkSub: {
    marginTop: 3,
    fontFamily: fonts.sansBold,
    fontSize: 8,
    letterSpacing: 1.3,
    color: colors.inkFaint,
  },
  headline: {
    marginTop: 28,
    fontFamily: fonts.figureSemiBold,
    fontSize: 36,
    lineHeight: 36,
    letterSpacing: -1.6,
    color: colors.ink,
  },
  copy: {
    marginTop: 12,
    maxWidth: 310,
    fontFamily: fonts.sans,
    fontSize: 12,
    lineHeight: 18.5,
    color: colors.inkSoft,
  },
  form: {
    marginTop: 20,
    gap: 13,
  },
  segmented: {
    flexDirection: 'row',
    padding: 2,
    borderRadius: 6,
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
  segmentActiveText: {
    fontFamily: fonts.sansBold,
    fontSize: 11.5,
    color: colors.signal,
  },
  submit: {
    marginTop: 2,
  },
  privacy: {
    marginTop: 20,
    paddingTop: 13,
    borderTopWidth: 1,
    borderTopColor: 'rgba(16, 16, 16, 0.14)',
  },
  privacyText: {
    fontFamily: fonts.sans,
    fontSize: 10,
    lineHeight: 15,
    color: colors.inkFaint,
  },
})
