import { useState } from 'react'
import { useRouter } from 'expo-router'
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { ApiError } from '@orrery/api-client'
import { PaperBackground } from '@/components/PaperBackground'
import { StackHeader } from '@/components/StackHeader'
import { Button, ErrorBanner, Panel, TextField } from '@/components/ui'
import { api } from '@/lib/api'
import { messageForApiError } from '@/lib/errors'
import { useSession } from '@/session/session-context'
import { colors, fonts, spacing } from '@/theme/tokens'

export default function AccountSettingsScreen() {
  const router = useRouter()
  const { user, refreshUser, signOut } = useSession()

  const [displayName, setDisplayName] = useState(user?.display_name ?? '')
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({})
  const [profileError, setProfileError] = useState('')
  const [profileSuccess, setProfileSuccess] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({})
  const [passwordError, setPasswordError] = useState('')
  const [changingPassword, setChangingPassword] = useState(false)

  async function handleSaveProfile() {
    if (savingProfile) return
    const trimmed = displayName.trim()
    if (!trimmed) {
      setProfileErrors({ display_name: 'Enter a display name.' })
      return
    }
    if (trimmed.length > 80) {
      setProfileErrors({ display_name: 'Display name must be at most 80 characters.' })
      return
    }
    setSavingProfile(true)
    setProfileErrors({})
    setProfileError('')
    setProfileSuccess('')
    try {
      await api.updateMe({ display_name: trimmed })
      await refreshUser()
      setProfileSuccess('Display name updated.')
    } catch (caught) {
      if (caught instanceof ApiError) {
        const fieldErrors: Record<string, string> = {}
        for (const detail of caught.details) fieldErrors[detail.field] = detail.message
        setProfileErrors(fieldErrors)
        setProfileError(
          caught.code === 'network_error'
            ? messageForApiError(caught, 'Could not update your profile.')
            : caught.message,
        )
      } else {
        setProfileError('Could not update your profile. Please try again.')
      }
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleChangePassword() {
    if (changingPassword) return
    const nextErrors: Record<string, string> = {}
    if (!currentPassword) nextErrors.current_password = 'Enter your current password.'
    if (!newPassword) nextErrors.new_password = 'Enter a new password.'
    else if (newPassword.length < 12) {
      nextErrors.new_password = 'New password must be at least 12 characters.'
    } else if (newPassword.length > 128) {
      nextErrors.new_password = 'New password must be at most 128 characters.'
    }
    if (confirmPassword !== newPassword) {
      nextErrors.confirm_password = 'Passwords do not match.'
    }
    if (Object.keys(nextErrors).length > 0) {
      setPasswordErrors(nextErrors)
      return
    }

    setChangingPassword(true)
    setPasswordErrors({})
    setPasswordError('')
    try {
      await api.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      })
      Alert.alert(
        'Password changed',
        'Every session on your account was signed out. Sign in again with your new password.',
        [{ text: 'OK', onPress: () => void finishPasswordChange() }],
      )
    } catch (caught) {
      if (caught instanceof ApiError) {
        const fieldErrors: Record<string, string> = {}
        for (const detail of caught.details) fieldErrors[detail.field] = detail.message
        setPasswordErrors(fieldErrors)
        if (caught.code === 'invalid_credentials') {
          setPasswordError('Current password is incorrect.')
        } else if (caught.code === 'rate_limited') {
          setPasswordError('Too many failed attempts. Try again later.')
        } else if (caught.code === 'network_error') {
          setPasswordError(messageForApiError(caught, 'Could not change your password.'))
        } else {
          setPasswordError(caught.message)
        }
      } else {
        setPasswordError('Could not change your password. Please try again.')
      }
    } finally {
      setChangingPassword(false)
    }
  }

  async function finishPasswordChange() {
    await signOut()
    router.replace('/sign-in')
  }

  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StackHeader
        title="Account settings"
        subtitle={user ? `@${user.username}` : 'Profile and password'}
        onBack={() => {
          if (router.canGoBack()) router.back()
          else router.replace('/more')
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
          <Panel style={styles.panel}>
            <Text style={styles.panelTitle}>Profile</Text>
            <View style={styles.readonlyField}>
              <Text style={styles.label}>Username</Text>
              <Text style={styles.readonlyValue}>@{user?.username ?? 'unknown'}</Text>
            </View>
            <ErrorBanner message={profileError} />
            <TextField
              label="Display name"
              value={displayName}
              onChangeText={(value) => {
                setDisplayName(value)
                if (profileErrors.display_name) {
                  setProfileErrors((current) => ({ ...current, display_name: '' }))
                }
                if (profileSuccess) setProfileSuccess('')
              }}
              placeholder="How your name appears to you"
              maxLength={80}
              error={profileErrors.display_name}
            />
            {profileSuccess ? (
              <Text style={styles.successText}>{profileSuccess}</Text>
            ) : null}
            <Button
              title="Save display name"
              variant="secondary"
              loading={savingProfile}
              onPress={() => void handleSaveProfile()}
            />
          </Panel>

          <Panel style={styles.panel}>
            <Text style={styles.panelTitle}>Change password</Text>
            <ErrorBanner message={passwordError} />
            <TextField
              label="Current password"
              value={currentPassword}
              onChangeText={(value) => {
                setCurrentPassword(value)
                if (passwordErrors.current_password) {
                  setPasswordErrors((current) => ({ ...current, current_password: '' }))
                }
              }}
              placeholder="Current password"
              secureTextEntry
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              error={passwordErrors.current_password}
            />
            <TextField
              label="New password"
              value={newPassword}
              onChangeText={(value) => {
                setNewPassword(value)
                if (passwordErrors.new_password) {
                  setPasswordErrors((current) => ({ ...current, new_password: '' }))
                }
              }}
              placeholder="At least 12 characters"
              secureTextEntry
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              error={passwordErrors.new_password}
            />
            <TextField
              label="Confirm new password"
              value={confirmPassword}
              onChangeText={(value) => {
                setConfirmPassword(value)
                if (passwordErrors.confirm_password) {
                  setPasswordErrors((current) => ({ ...current, confirm_password: '' }))
                }
              }}
              placeholder="Type the new password again"
              secureTextEntry
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              error={passwordErrors.confirm_password}
            />
            <Button
              title="Change password"
              loading={changingPassword}
              onPress={() => void handleChangePassword()}
            />
          </Panel>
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
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  panel: {
    padding: 14,
    gap: 12,
  },
  panelTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    letterSpacing: -0.35,
    color: colors.ink,
  },
  helper: {
    fontFamily: fonts.sans,
    fontSize: 10.5,
    lineHeight: 15.5,
    color: colors.inkSoft,
  },
  readonlyField: {
    padding: 10,
    gap: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceSoft,
  },
  label: {
    fontFamily: fonts.sansBold,
    fontSize: 9,
    letterSpacing: 0.75,
    textTransform: 'uppercase',
    color: colors.inkFaint,
  },
  readonlyValue: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 13,
    color: colors.ink,
  },
  successText: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 11,
    lineHeight: 15,
    color: colors.income,
  },
  footnote: {
    fontFamily: fonts.sans,
    fontSize: 10,
    lineHeight: 15,
    color: colors.inkFaint,
    paddingHorizontal: 2,
  },
})
