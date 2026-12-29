import { useState } from 'react'
import { useRouter } from 'expo-router'
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Check, RefreshCw, X } from 'lucide-react-native'
import { PaperBackground } from '@/components/PaperBackground'
import { StackHeader } from '@/components/StackHeader'
import { Button, ErrorBanner } from '@/components/ui'
import { useServerConfig } from '@/server/server-config'
import { normalizeServerUrl } from '@/server/server-url'
import { useSession } from '@/session/session-context'
import { colors, fonts, radius, spacing } from '@/theme/tokens'

export default function ServerSettingsScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { status } = useSession()
  const { serverUrl, defaultServerUrl, isCustom, setServerUrl, resetServerUrl } =
    useServerConfig()

  const [urlText, setUrlText] = useState(serverUrl)
  const [error, setError] = useState('')
  const [testState, setTestState] = useState<{ ok: boolean; message: string } | null>(null)
  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [resetting, setResetting] = useState(false)

  function updateUrl(value: string) {
    setUrlText(value)
    if (error) setError('')
    if (testState) setTestState(null)
  }

  async function handleTest() {
    if (testing || saving) return
    const normalized = normalizeServerUrl(urlText)
    if (!normalized.ok) {
      setError(normalized.error)
      setTestState(null)
      return
    }
    setError('')
    setTestState(null)
    setTesting(true)
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 6000)
    try {
      const response = await fetch(`${normalized.apiBaseUrl}/health`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      })
      if (!response.ok) {
        throw new Error(`The server answered with HTTP ${response.status}.`)
      }
      const body = (await response.json()) as {
        status?: string
        service?: string
        version?: string
      }
      if (body.status !== 'ok') {
        throw new Error('The server answered, but not like an Orrery API.')
      }
      setTestState({
        ok: true,
        message: `Connected to ${body.service ?? 'Orrery API'}${body.version ? ` (version ${body.version})` : ''}.`,
      })
    } catch (caught) {
      const reason =
        caught instanceof Error
          ? caught.name === 'AbortError'
            ? 'The request timed out after 6 seconds.'
            : caught.message
          : 'Unknown network error.'
      setTestState({
        ok: false,
        message: `Could not reach ${normalized.apiBaseUrl}/health. ${reason}`,
      })
    } finally {
      clearTimeout(timeout)
      setTesting(false)
    }
  }

  async function handleSave() {
    if (saving || resetting) return
    const normalized = normalizeServerUrl(urlText)
    if (!normalized.ok) {
      setError(normalized.error)
      return
    }
    const changing = normalized.serverUrl !== serverUrl
    setSaving(true)
    setError('')
    try {
      const result = await setServerUrl(urlText)
      if (!result.ok) {
        setError(result.error)
        return
      }
      if (status === 'authenticated' && changing) {
        router.replace('/sign-in')
      } else {
        router.back()
      }
    } catch {
      setError('Could not save the server URL. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  async function handleReset() {
    if (resetting || saving) return
    const changing = serverUrl !== defaultServerUrl
    setResetting(true)
    setError('')
    try {
      await resetServerUrl()
      setUrlText(defaultServerUrl)
      setTestState(null)
      if (status === 'authenticated' && changing) {
        router.replace('/sign-in')
      } else {
        router.back()
      }
    } catch {
      setError('Could not reset the server URL. Please try again.')
    } finally {
      setResetting(false)
    }
  }

  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StackHeader
        title="Server connection"
        subtitle="Saved on this device"
        close
        onBack={() => router.back()}
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]}
          keyboardShouldPersistTaps="handled"
        >
          <ErrorBanner message={error} />

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Server URL</Text>
            <TextInput
              testID="server-url-input"
              value={urlText}
              onChangeText={updateUrl}
              placeholder="http://192.168.1.20:8080"
              placeholderTextColor={colors.inkFaint}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={[styles.input, error ? styles.inputError : null]}
              accessibilityLabel="Server URL"
            />
          </View>

          {testState ? (
            <View
              style={[styles.testResult, testState.ok ? styles.testOk : styles.testFail]}
              accessibilityRole="alert"
            >
              {testState.ok ? (
                <Check color={colors.income} size={15} strokeWidth={2.4} />
              ) : (
                <X color={colors.expense} size={15} strokeWidth={2.4} />
              )}
              <Text
                style={[
                  styles.testMessage,
                  { color: testState.ok ? colors.income : colors.expense },
                ]}
              >
                {testState.message}
              </Text>
            </View>
          ) : null}

          <Button
            title={testing ? 'Testing connection…' : 'Test connection'}
            variant="secondary"
            loading={testing}
            disabled={saving || resetting}
            onPress={() => void handleTest()}
          />

          <View style={styles.defaultPanel}>
            <View style={styles.defaultHead}>
              <Text style={styles.micro}>DEFAULT SERVER</Text>
              {isCustom ? (
                <View style={styles.customChip}>
                  <Text style={styles.customChipText}>CUSTOM IN USE</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.defaultUrl}>{defaultServerUrl}</Text>
          </View>

          <View style={styles.actions}>
            <Button
              testID="server-save-button"
              title="Save and connect"
              loading={saving}
              disabled={testing || resetting}
              onPress={() => void handleSave()}
            />
            {isCustom ? (
              <Button
                title="Reset to default"
                variant="dangerSoft"
                loading={resetting}
                disabled={saving || testing}
                onPress={() => void handleReset()}
                leftIcon={<RefreshCw color={colors.ink} size={15} strokeWidth={2} />}
              />
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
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
    fontFamily: fonts.sansSemiBold,
    fontSize: 13,
    color: colors.ink,
  },
  inputError: {
    borderColor: colors.danger600,
  },
  testResult: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    padding: 10,
    borderRadius: radius.control,
    borderWidth: 1,
  },
  testOk: {
    backgroundColor: colors.incomeSoft,
    borderColor: 'rgba(28, 107, 74, 0.25)',
  },
  testFail: {
    backgroundColor: colors.expenseSoft,
    borderColor: 'rgba(163, 58, 44, 0.25)',
  },
  testMessage: {
    flex: 1,
    fontFamily: fonts.sansSemiBold,
    fontSize: 10.5,
    lineHeight: 15,
  },
  defaultPanel: {
    padding: 12,
    gap: 5,
    borderRadius: radius.panel,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceSoft,
  },
  defaultHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  micro: {
    fontFamily: fonts.sansBold,
    fontSize: 8.5,
    letterSpacing: 1.1,
    color: colors.inkFaint,
  },
  customChip: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 3,
    backgroundColor: colors.carbon900,
  },
  customChipText: {
    fontFamily: fonts.sansBold,
    fontSize: 7.5,
    letterSpacing: 0.5,
    color: colors.signal,
  },
  defaultUrl: {
    fontFamily: fonts.sansBold,
    fontSize: 12.5,
    color: colors.ink,
  },
  actions: {
    gap: 8,
    marginTop: 2,
  },
  warning: {
    fontFamily: fonts.sans,
    fontSize: 10.5,
    lineHeight: 15.5,
    color: colors.inkFaint,
  },
})
