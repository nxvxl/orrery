import { useState } from 'react'
import { useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import {
  ChevronRight,
  Globe,
  Inbox,
  LogOut,
  Settings,
  ShieldCheck,
  Tags,
  UserRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native'
import { AppHeader } from '@/components/AppHeader'
import { PaperBackground } from '@/components/PaperBackground'
import { Button, PageTitle, Panel, sharedStyles } from '@/components/ui'
import { initialsOf } from '@/lib/format'
import { useServerConfig } from '@/server/server-config'
import { useSession } from '@/session/session-context'
import { colors, fonts, radius, spacing } from '@/theme/tokens'

export default function MoreScreen() {
  const router = useRouter()
  const { user, activeSpace, spaces, signOut } = useSession()
  const { serverUrl, isCustom } = useServerConfig()
  const [signingOut, setSigningOut] = useState(false)
  const name = user?.display_name || user?.username || 'You'
  const handle = `@${user?.username ?? 'unknown'}`
  const spaceRole = activeSpace?.role ? activeSpace.role.charAt(0).toUpperCase() + activeSpace.role.slice(1) : ''

  async function handleSignOut() {
    if (signingOut) return
    setSigningOut(true)
    try {
      await signOut()
      router.replace('/sign-in')
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StatusBar style="light" />
      <AppHeader />
      <ScrollView contentContainerStyle={sharedStyles.scrollContent}>
        <PageTitle title="Settings" subtitle={`${name} · ${handle}`} />

        <View style={styles.stack}>
          <Panel style={styles.profile}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initialsOf(name)}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.name}>{name}</Text>
              <Text style={styles.handle}>
                {handle}
                {spaceRole ? ` · ${spaceRole}` : ''}
              </Text>
            </View>
          </Panel>

          <Text style={styles.sectionLabel}>MANAGE</Text>
          <Panel style={styles.list}>
            <MenuRow
              icon={Tags}
              title="Categories"
              meta="Income and expense labels · default & custom"
              onPress={() => router.push('/categories')}
            />
            <MenuRow
              icon={Wallet}
              title="Space switcher"
              meta={`${activeSpace?.name ?? 'No space'} · ${spaces.length} ${spaces.length === 1 ? 'space' : 'spaces'}`}
              onPress={() => router.push('/space-switcher')}
            />
            <MenuRow
              icon={Settings}
              title="Space settings & sharing"
              meta={
                activeSpace
                  ? `${activeSpace.role === 'owner' ? 'Owner' : activeSpace.role === 'editor' ? 'Editor' : 'Viewer'} · members${activeSpace.role === 'owner' ? ', invites, settings' : ''}`
                  : 'Members and space settings'
              }
              onPress={() => router.push('/space-settings')}
            />
            <MenuRow
              icon={Inbox}
              title="Invitation inbox"
              meta="Invitations to join shared spaces"
              onPress={() => router.push('/inbox')}
            />
            <MenuRow
              icon={UserRound}
              title="Account settings"
              meta="Display name and password"
              onPress={() => router.push('/account-settings')}
            />
            <MenuRow
              icon={Globe}
              title="Server connection"
              meta={`${serverUrl}${isCustom ? ' · custom' : ' · default'}`}
              onPress={() => router.push('/server-settings')}
            />
          </Panel>

          <Text style={styles.sectionLabel}>SESSION</Text>
          <Panel style={styles.sessionPanel}>
            <Button
              title="Sign out"
              variant="dangerSoft"
              loading={signingOut}
              onPress={() => void handleSignOut()}
              leftIcon={<LogOut color={colors.ink} size={16} strokeWidth={2} />}
            />
          </Panel>

          <View style={styles.privacyNote}>
            <ShieldCheck color={colors.inkSoft} size={14} strokeWidth={1.9} />
            <Text style={styles.privacyText}>
              No analytics and no bank connections. Your books are visible only to members of each
              space, and assets stay at purchase cost.
            </Text>
          </View>
          <Text style={styles.version}>ORRERY MOBILE · PREVIEW</Text>
        </View>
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
  onPress?: () => void
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && onPress ? styles.rowPressed : null]}
    >
      <View style={styles.rowGlyph}>
        <Icon color={colors.carbon700} size={17} strokeWidth={1.9} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {meta}
        </Text>
      </View>
      {onPress ? <ChevronRight color={colors.inkFaint} size={16} /> : null}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  stack: {
    gap: spacing.md,
  },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 13,
  },
  avatar: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    backgroundColor: colors.carbon900,
  },
  avatarText: {
    fontFamily: fonts.sansBold,
    fontSize: 13,
    color: colors.signal,
  },
  name: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    letterSpacing: -0.35,
    color: colors.ink,
  },
  handle: {
    marginTop: 2,
    fontFamily: fonts.sans,
    fontSize: 10.5,
    color: colors.inkSoft,
  },
  sectionLabel: {
    marginTop: 2,
    marginHorizontal: 2,
    marginBottom: -4,
    fontFamily: fonts.sansBold,
    fontSize: 8.5,
    letterSpacing: 1.3,
    color: colors.inkFaint,
  },
  list: {
    padding: 0,
    overflow: 'hidden',
  },
  sessionPanel: {
    padding: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 56,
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
    color: colors.inkSoft,
  },
  privacyNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 2,
    marginTop: 2,
  },
  privacyText: {
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: 10,
    lineHeight: 15,
    color: colors.inkFaint,
  },
  version: {
    marginTop: 2,
    textAlign: 'center',
    fontFamily: fonts.sansBold,
    fontSize: 8.5,
    letterSpacing: 1.1,
    color: colors.inkFaint,
  },
})
