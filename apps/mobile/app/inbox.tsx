import { useState } from 'react'
import { useRouter } from 'expo-router'
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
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

export default function InboxScreen() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { refreshSpaces } = useSession()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')

  const inboxQuery = useQuery({
    queryKey: ['inbox'],
    queryFn: () => api.listInbox(),
  })

  async function invalidateInbox() {
    await queryClient.invalidateQueries({ queryKey: ['inbox'] })
  }

  async function handleAccept(invitationId: string) {
    if (busyId) return
    setBusyId(invitationId)
    setError('')
    try {
      const member = await api.acceptInvitation(invitationId)
      await invalidateInbox()
      await refreshSpaces(member.space_id)
      router.replace('/')
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'invitation_expired') {
        setError('This invitation has expired and can no longer be accepted.')
      } else if (caught instanceof ApiError && caught.code === 'invitation_not_pending') {
        setError('This invitation is no longer pending. Refreshing your inbox.')
      } else {
        setError(messageForApiError(caught, 'Could not accept this invitation.'))
      }
      await invalidateInbox()
    } finally {
      setBusyId(null)
    }
  }

  async function handleDecline(invitationId: string) {
    if (busyId) return
    setBusyId(invitationId)
    setError('')
    try {
      await api.declineInvitation(invitationId)
      await invalidateInbox()
    } catch (caught) {
      setError(messageForApiError(caught, 'Could not decline this invitation.'))
      await invalidateInbox()
    } finally {
      setBusyId(null)
    }
  }

  const invitations = inboxQuery.data ?? []

  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StackHeader
        title="Invitation inbox"
        subtitle="Invitations to join spaces"
        onBack={() => {
          if (router.canGoBack()) router.back()
          else router.replace('/more')
        }}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <ErrorBanner message={error} />

        {inboxQuery.isLoading ? (
          <Panel style={styles.statePanel}>
            <ActivityIndicator color={colors.ink} />
            <Text style={styles.muted}>Loading invitations…</Text>
          </Panel>
        ) : inboxQuery.isError ? (
          <View style={styles.stack}>
            <ErrorBanner
              message={
                inboxQuery.error instanceof ApiError
                  ? inboxQuery.error.message
                  : messageForApiError(inboxQuery.error, 'Could not load your inbox.')
              }
            />
            <Button
              title="Try again"
              variant="secondary"
              onPress={() => void inboxQuery.refetch()}
            />
          </View>
        ) : invitations.length === 0 ? (
          <Panel style={styles.emptyPanel}>
            <Text style={styles.emptyTitle}>No pending invitations</Text>
            <Text style={styles.muted}>
              When someone invites your username to a shared space, the invitation appears here.
              You can accept or decline it; nothing is shared until you accept.
            </Text>
          </Panel>
        ) : (
          <View style={styles.stack}>
            <Text style={styles.sectionLabel}>
              PENDING · {invitations.length}
            </Text>
            {invitations.map((invitation) => {
              const busy = busyId === invitation.id
              return (
                <Panel key={invitation.id} style={styles.card}>
                  <View style={styles.cardHead}>
                    <ProfileMark name={invitation.space_name} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.spaceName} numberOfLines={1}>
                        {invitation.space_name}
                      </Text>
                      <Text style={styles.invitedBy} numberOfLines={1}>
                        Invited by {invitation.inviter_display_name} (@
                        {invitation.inviter_username})
                      </Text>
                    </View>
                    <View style={styles.roleChip}>
                      <Text style={styles.roleChipText}>
                        {invitation.role === 'editor' ? 'EDITOR' : 'VIEWER'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.meta}>
                    {invitation.role === 'editor'
                      ? 'You can add and change accounts, categories, transactions, and assets.'
                      : 'You can read everything in this space but cannot change records.'}
                  </Text>
                  <Text style={styles.expires}>
                    Expires {formatDate(invitation.expires_at.slice(0, 10), 'medium')}
                  </Text>
                  <View style={styles.actions}>
                    <Button
                      title="Decline"
                      variant="secondary"
                      loading={busy}
                      disabled={busyId !== null && !busy}
                      onPress={() => void handleDecline(invitation.id)}
                      style={{ flex: 1 }}
                    />
                    <Button
                      title="Accept"
                      loading={busy}
                      disabled={busyId !== null && !busy}
                      onPress={() => void handleAccept(invitation.id)}
                      style={{ flex: 1 }}
                    />
                  </View>
                </Panel>
              )
            })}
          </View>
        )}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  stack: {
    gap: spacing.md,
  },
  statePanel: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 24,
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
  sectionLabel: {
    marginHorizontal: 2,
    marginBottom: -4,
    fontFamily: fonts.sansBold,
    fontSize: 8.5,
    letterSpacing: 1.2,
    color: colors.inkSoft,
  },
  card: {
    padding: 13,
    gap: 8,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  spaceName: {
    fontFamily: fonts.sansBold,
    fontSize: 14,
    letterSpacing: -0.25,
    color: colors.ink,
  },
  invitedBy: {
    marginTop: 2,
    fontFamily: fonts.sans,
    fontSize: 10,
    color: colors.inkSoft,
  },
  roleChip: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: radius.chip,
    backgroundColor: colors.carbon900,
  },
  roleChipText: {
    fontFamily: fonts.sansBold,
    fontSize: 8,
    letterSpacing: 0.6,
    color: colors.signal,
  },
  meta: {
    fontFamily: fonts.sans,
    fontSize: 10.5,
    lineHeight: 15.5,
    color: colors.inkSoft,
  },
  expires: {
    fontFamily: fonts.sans,
    fontSize: 10,
    color: colors.inkFaint,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
})
