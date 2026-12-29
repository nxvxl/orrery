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

export default function SignInScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { signIn } = useSession()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    if (submitting) return
    if (!username.trim() || !password) {
      setError('Enter your username and password.')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      await signIn({ username: username.trim(), password })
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

          <Text style={styles.headline}>Every account,{'\n'}in its own orbit.</Text>
          <Text style={styles.copy}>
            A calm, private ledger for income, expenses, and what you own — alone or in a shared
            space.
          </Text>

          <View style={styles.form}>
            <View style={styles.segmented}>
              <View style={[styles.segment, styles.segmentActive]}>
                <Text style={styles.segmentActiveText}>Sign in</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/register')}
                style={styles.segment}
              >
                <Text style={styles.segmentText}>Create account</Text>
              </Pressable>
            </View>

            <ErrorBanner message={error} />

            <TextField
              testID="sign-in-username"
              label="Username"
              value={username}
              onChangeText={setUsername}
              placeholder="alex"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username"
              textContentType="username"
              returnKeyType="next"
            />
            <TextField
              testID="sign-in-password"
              label="Password"
              value={password}
              onChangeText={setPassword}
              placeholder="Your password"
              secureTextEntry
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={() => void handleSubmit()}
            />

            <Button
              testID="sign-in-submit"
              title="Sign in"
              onPress={() => void handleSubmit()}
              loading={submitting}
              style={styles.submit}
            />
          </View>

          <View style={styles.privacy}>
            <Text style={styles.privacyText}>
              No email needed. Password recovery isn't available yet, so keep your password safe.
              Your books stay visible only to you and the people you invite.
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
    maxWidth: 300,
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
