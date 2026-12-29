import { useState } from 'react'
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
import { ApiError } from '@orrery/api-client'
import { ProfileMark } from '@/components/Glyphs'
import { PaperBackground } from '@/components/PaperBackground'
import { StackHeader } from '@/components/StackHeader'
import { Button, ErrorBanner, Panel } from '@/components/ui'
import { api } from '@/lib/api'
import { messageForApiError } from '@/lib/errors'
import { formatDate } from '@/lib/format'
import { useSession } from '@/session/session-context'
import { colors, fonts, radius, spacing } from '@/theme/tokens'

export default function SpaceInvitationsScreen() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { activeSpace } = useSession()
  const spaceId = activeSpace?.id
  const isOwner = activeSpace?.role === 'owner'

  const [username, setUsername] = useState('')
  const [role, setRole] = useState<'editor' | 'viewer'>('editor')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [success, setSuccess] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [revokingId, setRevokingId] = useState<string | null>(null)

  const invitationsQuery = useQuery({
    queryKey: ['space-invitations', spaceId],
    enabled: Boolean(spaceId && isOwner),
    queryFn: () => {
      if (!spaceId) throw new Error('No active space')
      return api.listSpaceInvitations(spaceId)
    },
  })

  async function invalidateInvitations() {
    if (!spaceId) return
    await queryClient.invalidateQueries({ queryKey: ['space-invitations', spaceId] })
  }

  if (!activeSpace) {
    return (
      <View style={styles.screen}>
        <PaperBackground />
        <StackHeader title="Pending invitations" onBack={() => router.replace('/')} />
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
          title="Pending invitations"
          subtitle={`${activeSpace.name} · ${activeSpace.role}`}
          onBack={() => {
            if (router.canGoBack()) router.back()
            else router.replace('/space-settings')
          }}
        />
        <View style={styles.center}>
          <Text style={styles.guardTitle}>Owner access required</Text>
          <Text style={styles.guardBody}>
            Only the owner of {activeSpace.name} can invite people, view pending invitations, or
            revoke them.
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

  async function handleInvite() {
    if (submitting || !spaceId) return
    const trimmed = username.trim()
    if (!trimmed) {
      setErrors({ username: 'Enter a username.' })
      return
    }
    setSubmitting(true)
    setErrors({})
    setFormError('')
    setSuccess('')
    try {
      const invitation = await api.inviteMember(spaceId, {
        username: trimmed.toLowerCase(),
        role,
      })
      setUsername('')
      setSuccess(`Invitation sent to @${invitation.invitee_username}.`)
      await invalidateInvitations()
    } catch (caught) {
      if (caught instanceof ApiError) {
        const fieldErrors: Record<string, string> = {}
        for (const detail of caught.details) fieldErrors[detail.field] = detail.message
        setErrors(fieldErrors)
        if (caught.code === 'user_not_found') {
          setFormError('No registered user with that username.')
        } else if (caught.code === 'already_member') {
          setFormError('That user is already a member of this space.')
        } else if (caught.code === 'invitation_exists') {
          setFormError('A pending invitation already exists for this user.')
        } else if (caught.code === 'rate_limited') {
          setFormError('Too many invitations sent recently. Try again later.')
        } else if (caught.code === 'network_error') {
          setFormError(messageForApiError(caught, 'Could not send this invitation.'))
        } else {
          setFormError(caught.message)
        }
      } else {
        setFormError('Could not send this invitation. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  async function performRevoke(invitationId: string) {
    if (!spaceId || revokingId) return
    setRevokingId(invitationId)
    setFormError('')
    setSuccess('')
    try {
      await api.revokeInvitation(spaceId, invitationId)
      await invalidateInvitations()
    } catch (caught) {
      setFormError(messageForApiError(caught, 'Could not revoke this invitation.'))
    } finally {
      setRevokingId(null)
    }
  }

  function confirmRevoke(invitationId: string, name: string, inviteeUsername: string) {
    Alert.alert(
      'Revoke invitation?',
      `Revoke the invitation for ${name} (@${inviteeUsername})? It will no longer be valid.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Revoke',
          style: 'destructive',
          onPress: () => void performRevoke(invitationId),
        },
      ],
    )
  }

  const invitations = invitationsQuery.data ?? []

  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StackHeader
        title="Pending invitations"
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
          {success ? (
            <View style={styles.successBanner}>
              <Text style={styles.successText}>{success}</Text>
            </View>
          ) : null}

          <Panel style={styles.formPanel}>
            <Text style={styles.formTitle}>Invite by username</Text>
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Username</Text>
              <TextInput
                value={username}
                onChangeText={(value) => {
                  setUsername(value)
                  if (errors.username) setErrors((current) => ({ ...current, username: '' }))
                }}
                placeholder="username"
                placeholderTextColor={colors.inkFaint}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="off"
                style={[styles.input, errors.username && styles.fieldErrorBorder]}
              />
              {errors.username ? (
                <Text style={styles.errorText}>• {errors.username}</Text>
              ) : null}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Role</Text>
              <View style={styles.segmented}>
                {(
                  [
                    ['editor', 'Editor'],
                    ['viewer', 'Viewer'],
                  ] as const
                ).map(([value, label]) => {
                  const selected = role === value
                  return (
                    <Pressable
                      key={value}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => setRole(value)}
                      style={[styles.segment, selected && styles.segmentActive]}
                    >
                      <Text style={[styles.segmentText, selected && styles.segmentTextActive]}>
                        {label}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            </View>

            <Button
              title="Send invitation"
              loading={submitting}
              onPress={() => void handleInvite()}
            />
          </Panel>

          <Text style={styles.sectionLabel}>
            PENDING INVITATIONS · {invitations.length}
          </Text>
          {invitationsQuery.isLoading ? (
            <Panel style={styles.statePanel}>
              <ActivityIndicator color={colors.ink} />
              <Text style={styles.muted}>Loading invitations…</Text>
            </Panel>
          ) : invitationsQuery.isError ? (
            <View style={styles.stack}>
              <ErrorBanner
                message={
                  invitationsQuery.error instanceof ApiError
                    ? invitationsQuery.error.message
                    : messageForApiError(invitationsQuery.error, 'Could not load invitations.')
                }
              />
              <Button
                title="Try again"
                variant="secondary"
                onPress={() => void invitationsQuery.refetch()}
              />
            </View>
          ) : invitations.length === 0 ? (
            <Panel style={styles.emptyPanel}>
              <Text style={styles.emptyTitle}>No pending invitations</Text>
              <Text style={styles.muted}>
                Invite an existing Orrery user by their username. They will see the invitation in
                their Invitation inbox.
              </Text>
            </Panel>
          ) : (
            <Panel style={styles.listPanel}>
              {invitations.map((invitation, index) => {
                const revoking = revokingId === invitation.id
                return (
                  <View
                    key={invitation.id}
                    style={[styles.row, index > 0 && styles.rowDivider]}
                  >
                    <ProfileMark name={invitation.invitee_display_name} />
                    <View style={styles.rowMain}>
                      <Text style={styles.name} numberOfLines={1}>
                        {invitation.invitee_display_name}
                      </Text>
                      <Text style={styles.handle} numberOfLines={1}>
                        @{invitation.invitee_username} ·{' '}
                        {invitation.role === 'editor' ? 'Editor' : 'Viewer'}
                      </Text>
                      <Text style={styles.expires}>
                        Expires {formatDate(invitation.expires_at.slice(0, 10), 'medium')}
                      </Text>
                    </View>
                    <Button
                      title={revoking ? 'Revoking…' : 'Revoke'}
                      variant="dangerSoft"
                      loading={revoking}
                      disabled={revokingId !== null}
                      onPress={() =>
                        confirmRevoke(
                          invitation.id,
                          invitation.invitee_display_name,
                          invitation.invitee_username,
                        )
                      }
                      style={styles.revokeButton}
                    />
                  </View>
                )
              })}
            </Panel>
          )}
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
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  formPanel: {
    padding: 14,
    gap: 12,
  },
  formTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    letterSpacing: -0.35,
    color: colors.ink,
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
  successBanner: {
    padding: 10,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: 'rgba(28, 107, 74, 0.25)',
    backgroundColor: colors.incomeSoft,
  },
  successText: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 11,
    lineHeight: 15,
    color: colors.income,
  },
  sectionLabel: {
    marginHorizontal: 2,
    marginBottom: -4,
    fontFamily: fonts.sansBold,
    fontSize: 8.5,
    letterSpacing: 1.2,
    color: colors.inkSoft,
  },
  statePanel: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 24,
  },
  stack: {
    gap: spacing.md,
  },
  emptyPanel: {
    padding: 18,
    gap: 6,
  },
  emptyTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 17,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.sans,
    fontSize: 11.5,
    lineHeight: 17,
    color: colors.inkSoft,
  },
  listPanel: {
    padding: 0,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 64,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(214, 214, 211, 0.75)',
  },
  rowMain: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontFamily: fonts.sansBold,
    fontSize: 12.5,
    letterSpacing: -0.15,
    color: colors.ink,
  },
  handle: {
    marginTop: 2,
    fontFamily: fonts.sans,
    fontSize: 10,
    color: colors.inkSoft,
  },
  expires: {
    marginTop: 2,
    fontFamily: fonts.sans,
    fontSize: 9.5,
    color: colors.inkFaint,
  },
  revokeButton: {
    minHeight: 36,
    paddingHorizontal: 10,
  },
})
