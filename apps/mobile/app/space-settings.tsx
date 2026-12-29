import { useState } from 'react'
import { useRouter } from 'expo-router'
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useQuery } from '@tanstack/react-query'
import {
  ChevronRight,
  Inbox,
  LogOut,
  Mail,
  Settings,
  Users,
  type LucideIcon,
} from 'lucide-react-native'
import { PaperBackground } from '@/components/PaperBackground'
import { ReadOnlyBanner } from '@/components/ReadOnlyBanner'
import { StackHeader } from '@/components/StackHeader'
import { Button, ErrorBanner, Panel } from '@/components/ui'
import { api } from '@/lib/api'
import { messageForApiError } from '@/lib/errors'
import { initialsOf } from '@/lib/format'
import { timezoneLabel } from '@/lib/spaceOptions'
import { useSession } from '@/session/session-context'
import { colors, fonts, radius, spacing } from '@/theme/tokens'

function roleLabel(role: string): string {
  return role.charAt(0).toUpperCase() + role.slice(1)
}

export default function SpaceSettingsScreen() {
  const router = useRouter()
  const { activeSpace, leaveSpace } = useSession()
  const [leaving, setLeaving] = useState(false)
  const [error, setError] = useState('')
  const spaceId = activeSpace?.id

  const membersQuery = useQuery({
    queryKey: ['members', spaceId],
    enabled: Boolean(spaceId),
    queryFn: () => {
      if (!spaceId) throw new Error('No active space')
      return api.listMembers(spaceId)
    },
  })

  if (!activeSpace) {
    return (
      <View style={styles.screen}>
        <PaperBackground />
        <StackHeader title="Space settings" onBack={() => router.replace('/')} />
        <View style={styles.center}>
          <ErrorBanner message="No active space is selected. Open the space switcher to choose one." />
        </View>
      </View>
    )
  }

  const isOwner = activeSpace.role === 'owner'
  const isViewer = activeSpace.role === 'viewer'
  const memberCount = membersQuery.data?.length ?? 0

  function confirmLeave() {
    if (!activeSpace) return
    Alert.alert(
      `Leave “${activeSpace.name}”?`,
      'You will lose access to this space and all its accounts, transactions, and assets immediately. Records you created stay in the space.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave space',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setLeaving(true)
              setError('')
              try {
                await leaveSpace(activeSpace.id)
                router.replace('/')
              } catch (caught) {
                setError(messageForApiError(caught, 'Could not leave this space.'))
              } finally {
                setLeaving(false)
              }
            })()
          },
        },
      ],
    )
  }

  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StackHeader
        title="Space settings & sharing"
        subtitle={`${activeSpace.name} · ${roleLabel(activeSpace.role)}`}
        onBack={() => {
          if (router.canGoBack()) router.back()
          else router.replace('/more')
        }}
      />
      <ScrollView contentContainerStyle={styles.content}>
        {isViewer ? <ReadOnlyBanner /> : null}
        <ErrorBanner message={error} />

        <Panel style={styles.identity}>
          <View style={styles.spaceMark}>
            <Text style={styles.spaceMarkText}>{initialsOf(activeSpace.name).slice(0, 2)}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.spaceName} numberOfLines={1}>
              {activeSpace.name}
            </Text>
            <Text style={styles.spaceMeta} numberOfLines={1}>
              {activeSpace.base_currency ?? 'No currency'} ·{' '}
              {activeSpace.timezone ? timezoneLabel(activeSpace.timezone) : 'No timezone'}
            </Text>
          </View>
          <View style={styles.roleChip}>
            <Text style={styles.roleChipText}>{roleLabel(activeSpace.role).toUpperCase()}</Text>
          </View>
        </Panel>

        <Text style={styles.sectionLabel}>SHARING & SETTINGS</Text>
        <Panel style={styles.list}>
          {isOwner ? (
            <MenuRow
              icon={Settings}
              title="Space settings"
              meta="Name, timezone, base currency, delete space"
              onPress={() => router.push('/space/edit')}
            />
          ) : null}
          <MenuRow
            icon={Users}
            title="Members"
            meta={
              memberCount > 0
                ? `${memberCount} ${memberCount === 1 ? 'member' : 'members'} · roles${isOwner ? ', remove, ownership transfer' : ''}`
                : isOwner
                  ? 'View roles, remove members, transfer ownership'
                  : 'View members and roles'
            }
            onPress={() => router.push('/space/members')}
          />
          {isOwner ? (
            <MenuRow
              icon={Mail}
              title="Pending invitations"
              meta="Invite by username and revoke pending invites"
              onPress={() => router.push('/space/invitations')}
            />
          ) : null}
          <MenuRow
            icon={Inbox}
            title="Invitation inbox"
            meta="Invitations to join other spaces"
            onPress={() => router.push('/inbox')}
          />
        </Panel>

        {!isOwner ? (
          <>
            <Text style={styles.sectionLabel}>MEMBERSHIP</Text>
            <Panel style={styles.leavePanel}>
              <Button
                title="Leave space"
                variant="dangerSoft"
                loading={leaving}
                onPress={confirmLeave}
                leftIcon={<LogOut color={colors.ink} size={16} strokeWidth={2} />}
              />            </Panel>
          </>
        ) : null}
      </ScrollView>
    </View>
  )
}

function MenuRow({
  icon: Icon,
  title,
  meta,
  onPress,
}: {
  icon: LucideIcon
  title: string
  meta: string
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={styles.rowGlyph}>
        <Icon color={colors.carbon700} size={17} strokeWidth={1.9} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowMeta} numberOfLines={2}>
          {meta}
        </Text>
      </View>
      <ChevronRight color={colors.inkFaint} size={16} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.xl,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 13,
  },
  spaceMark: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 7,
    backgroundColor: colors.carbon900,
  },
  spaceMarkText: {
    fontFamily: fonts.sansBold,
    fontSize: 14,
    color: colors.signal,
  },
  spaceName: {
    fontFamily: fonts.sansBold,
    fontSize: 16,
    letterSpacing: -0.4,
    color: colors.ink,
  },
  spaceMeta: {
    marginTop: 3,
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
  sectionLabel: {
    marginHorizontal: 2,
    marginBottom: -4,
    fontFamily: fonts.sansBold,
    fontSize: 8.5,
    letterSpacing: 1.2,
    color: colors.inkSoft,
  },
  list: {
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
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  rowPressed: {
    backgroundColor: colors.surfaceSoft,
  },
  rowGlyph: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: 'rgba(16, 16, 16, 0.1)',
    backgroundColor: colors.surfaceSoft,
  },
  rowTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 12.5,
    letterSpacing: -0.15,
    color: colors.ink,
  },
  rowMeta: {
    marginTop: 2,
    fontFamily: fonts.sans,
    fontSize: 10,
    lineHeight: 14,
    color: colors.inkSoft,
  },
  helper: {
    paddingHorizontal: 2,
    fontFamily: fonts.sans,
    fontSize: 10.5,
    lineHeight: 15.5,
    color: colors.inkSoft,
  },
  leavePanel: {
    padding: 12,
    gap: 8,
  },
})
