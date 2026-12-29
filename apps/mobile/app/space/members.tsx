import { useState } from 'react'
import { useRouter } from 'expo-router'
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Ellipsis, UserPlus } from 'lucide-react-native'
import { ApiError, type Member, type SpaceRole } from '@orrery/api-client'
import { ActionSheetModal, type ActionSheetOption } from '@/components/ActionSheetModal'
import { ProfileMark } from '@/components/Glyphs'
import { PaperBackground } from '@/components/PaperBackground'
import { ReadOnlyBanner } from '@/components/ReadOnlyBanner'
import { StackHeader } from '@/components/StackHeader'
import { Button, ErrorBanner, Panel } from '@/components/ui'
import { api } from '@/lib/api'
import { messageForApiError } from '@/lib/errors'
import { useSession } from '@/session/session-context'
import { colors, fonts, radius, spacing } from '@/theme/tokens'

function roleLabel(role: SpaceRole): string {
  return role === 'owner' ? 'Owner' : role === 'editor' ? 'Editor' : 'Viewer'
}

export default function SpaceMembersScreen() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { activeSpace, user, refreshSpaces } = useSession()
  const spaceId = activeSpace?.id
  const isOwner = activeSpace?.role === 'owner'
  const isViewer = activeSpace?.role === 'viewer'
  const [selectedMember, setSelectedMember] = useState<Member | null>(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const membersQuery = useQuery({
    queryKey: ['members', spaceId],
    enabled: Boolean(spaceId),
    queryFn: () => {
      if (!spaceId) throw new Error('No active space')
      return api.listMembers(spaceId)
    },
  })

  const members = membersQuery.data ?? []

  async function invalidateMembers() {
    if (!spaceId) return
    await queryClient.invalidateQueries({ queryKey: ['members', spaceId] })
  }

  async function performRoleChange(member: Member, role: Exclude<SpaceRole, 'owner'>) {
    if (!spaceId || busyId) return
    setBusyId(member.user_id)
    setError('')
    try {
      await api.updateMemberRole(spaceId, member.user_id, role)
      await invalidateMembers()
    } catch (caught) {
      setError(messageForApiError(caught, 'Could not change this member role.'))
    } finally {
      setBusyId(null)
    }
  }

  async function performRemove(member: Member) {
    if (!spaceId || busyId) return
    setBusyId(member.user_id)
    setError('')
    try {
      await api.removeMember(spaceId, member.user_id)
      await invalidateMembers()
    } catch (caught) {
      setError(messageForApiError(caught, 'Could not remove this member.'))
    } finally {
      setBusyId(null)
    }
  }

  async function performTransfer(member: Member) {
    if (!spaceId || busyId) return
    setBusyId(member.user_id)
    setError('')
    try {
      await api.transferOwnership(spaceId, member.user_id)
      await refreshSpaces(spaceId)
      await invalidateMembers()
    } catch (caught) {
      setError(messageForApiError(caught, 'Could not transfer ownership.'))
    } finally {
      setBusyId(null)
    }
  }

  function confirmRemove(member: Member) {
    Alert.alert(
      `Remove ${member.display_name}?`,
      `${member.display_name} (@${member.username}) will lose access to this space immediately. Their recorded history stays in the space.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => void performRemove(member),
        },
      ],
    )
  }

  function confirmTransfer(member: Member) {
    Alert.alert(
      'Transfer ownership?',
      `Make ${member.display_name} (@${member.username}) the owner of ${activeSpace?.name ?? 'this space'}? You will become an editor and lose owner-only controls.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Transfer',
          onPress: () => void performTransfer(member),
        },
      ],
    )
  }

  function actionsFor(member: Member): ActionSheetOption[] {
    const actions: ActionSheetOption[] = []
    if (member.role === 'editor') {
      actions.push({
        label: 'Change to viewer',
        sub: 'Can read the space, cannot change records',
        onPress: () => void performRoleChange(member, 'viewer'),
      })
      actions.push({
        label: 'Transfer ownership',
        sub: 'Make this editor the owner; you become an editor',
        onPress: () => confirmTransfer(member),
      })
    } else {
      actions.push({
        label: 'Change to editor',
        sub: 'Can add and change accounts, transactions, and assets',
        onPress: () => void performRoleChange(member, 'editor'),
      })
    }
    actions.push({
      label: 'Remove from space',
      destructive: true,
      onPress: () => confirmRemove(member),
    })
    return actions
  }

  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StackHeader
        title="Members"
        subtitle={
          activeSpace
            ? `${activeSpace.name} · ${roleLabel(activeSpace.role)}`
            : 'No active space'
        }
        onBack={() => {
          if (router.canGoBack()) router.back()
          else router.replace('/space-settings')
        }}
      />
      <ScrollView contentContainerStyle={styles.content}>
        {isViewer ? <ReadOnlyBanner /> : null}
        <ErrorBanner message={error} />

        {isOwner ? (
          <Button
            title="Invite by username"
            variant="secondary"
            onPress={() => router.push('/space/invitations')}
            leftIcon={<UserPlus color={colors.ink} size={16} strokeWidth={2} />}
          />
        ) : null}

        {membersQuery.isLoading ? (
          <Panel style={styles.statePanel}>
            <ActivityIndicator color={colors.ink} />
            <Text style={styles.muted}>Loading members…</Text>
          </Panel>
        ) : membersQuery.isError ? (
          <View style={styles.stack}>
            <ErrorBanner
              message={
                membersQuery.error instanceof ApiError
                  ? membersQuery.error.message
                  : messageForApiError(membersQuery.error, 'Could not load members.')
              }
            />
            <Button
              title="Try again"
              variant="secondary"
              onPress={() => void membersQuery.refetch()}
            />
          </View>
        ) : members.length === 0 ? (
          <Panel style={styles.emptyPanel}>
            <Text style={styles.emptyTitle}>No members found</Text>
            <Text style={styles.muted}>
              Member information could not be loaded for this space.
            </Text>
          </Panel>
        ) : (
          <>
            <Text style={styles.sectionLabel}>
              MEMBERS · {members.length}
            </Text>
            <Panel style={styles.listPanel}>
              {members.map((member, index) => {
                const isYou = member.user_id === user?.id
                const canManage = Boolean(isOwner && !isYou && member.role !== 'owner')
                const busy = busyId === member.user_id
                return (
                  <Pressable
                    key={member.user_id}
                    accessibilityRole={canManage ? 'button' : undefined}
                    disabled={!canManage || busy}
                    onPress={() => setSelectedMember(member)}
                    style={({ pressed }) => [
                      styles.row,
                      index > 0 && styles.rowDivider,
                      pressed && canManage && styles.rowPressed,
                    ]}
                  >
                    <ProfileMark name={member.display_name} />
                    <View style={styles.rowMain}>
                      <View style={styles.titleLine}>
                        <Text style={styles.name} numberOfLines={1}>
                          {member.display_name}
                        </Text>
                        {isYou ? (
                          <View style={styles.youChip}>
                            <Text style={styles.youChipText}>YOU</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.handle} numberOfLines={1}>
                        @{member.username}
                      </Text>
                    </View>
                    {busy ? (
                      <ActivityIndicator color={colors.ink} size="small" />
                    ) : (
                      <View
                        style={[
                          styles.roleChip,
                          member.role === 'owner' && styles.roleChipOwner,
                        ]}
                      >
                        <Text style={styles.roleChipText}>{roleLabel(member.role).toUpperCase()}</Text>
                      </View>
                    )}
                    {canManage && !busy ? (
                      <Ellipsis color={colors.inkFaint} size={17} />
                    ) : null}
                  </Pressable>
                )
              })}
            </Panel>
          </>
        )}
      </ScrollView>

      <ActionSheetModal
        visible={Boolean(selectedMember)}
        title={selectedMember?.display_name ?? 'Member'}
        subtitle={selectedMember ? `@${selectedMember.username} · ${roleLabel(selectedMember.role)}` : undefined}
        options={selectedMember ? actionsFor(selectedMember) : []}
        onClose={() => setSelectedMember(null)}
      />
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
  listPanel: {
    padding: 0,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 58,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(214, 214, 211, 0.75)',
  },
  rowPressed: {
    backgroundColor: colors.surfaceSoft,
  },
  rowMain: {
    flex: 1,
    minWidth: 0,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  name: {
    flexShrink: 1,
    fontFamily: fonts.sansBold,
    fontSize: 12.5,
    letterSpacing: -0.15,
    color: colors.ink,
  },
  youChip: {
    paddingHorizontal: 4,
    paddingVertical: 1.5,
    borderRadius: 3,
    backgroundColor: colors.carbon900,
  },
  youChipText: {
    fontFamily: fonts.sansBold,
    fontSize: 7,
    letterSpacing: 0.5,
    color: colors.signal,
  },
  handle: {
    marginTop: 2,
    fontFamily: fonts.sans,
    fontSize: 10,
    color: colors.inkSoft,
  },
  roleChip: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: radius.chip,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  roleChipOwner: {
    borderColor: 'transparent',
    backgroundColor: colors.surfaceMuted,
  },
  roleChipText: {
    fontFamily: fonts.sansBold,
    fontSize: 8,
    letterSpacing: 0.5,
    color: colors.inkSoft,
  },
  helper: {
    paddingHorizontal: 2,
    fontFamily: fonts.sans,
    fontSize: 10.5,
    lineHeight: 15.5,
    color: colors.inkSoft,
  },
})
