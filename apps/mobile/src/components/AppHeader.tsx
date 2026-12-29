import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ChevronDown } from 'lucide-react-native'
import { BrandMark } from '@/components/BrandMark'
import { OfflineBanner } from '@/components/OfflineBanner'
import { initialsOf } from '@/lib/format'
import { useSession } from '@/session/session-context'
import { colors, fonts, radius, spacing } from '@/theme/tokens'

export function AppHeader() {
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const { activeSpace, user } = useSession()

  const spaceName = activeSpace?.name ?? 'No space'
  const currency = activeSpace?.base_currency ?? '—'
  const spaceInitials = initialsOf(spaceName).slice(0, 2)
  const userInitials = initialsOf(user?.display_name || user?.username || '?')

  return (
    <View style={[styles.wrap, { paddingTop: insets.top + 6 }]}>
      <View style={styles.bar}>
        <BrandMark size={30} />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Switch space"
          onPress={() => router.push('/space-switcher')}
          style={({ pressed }) => [styles.spaceChip, pressed && styles.pressed]}
        >
          <View style={styles.spaceMark}>
            <Text style={styles.spaceMarkText}>{spaceInitials}</Text>
          </View>
          <View style={styles.spaceText}>
            <Text numberOfLines={1} style={styles.spaceName}>
              {spaceName}
            </Text>
            <Text style={styles.spaceCurrency}>{currency}</Text>
          </View>
          <ChevronDown color="rgba(255,255,255,0.6)" size={12} strokeWidth={2.2} />
        </Pressable>

        <View style={styles.spacer} />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open Settings"
          onPress={() => router.push('/more')}
          style={({ pressed }) => [styles.avatar, pressed && styles.pressed]}
        >
          <Text style={styles.avatarText}>{userInitials}</Text>
        </Pressable>
      </View>
      <OfflineBanner variant="dark" />
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.carbon950,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  bar: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  pressed: {
    opacity: 0.78,
  },
  spaceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    paddingVertical: 3,
    paddingLeft: 4,
    paddingRight: 8,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.06)',
    maxWidth: 190,
  },
  spaceMark: {
    width: 30,
    height: 30,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.signal,
  },
  spaceMarkText: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    color: colors.carbon950,
    letterSpacing: -0.2,
  },
  spaceText: {
    minWidth: 0,
  },
  spaceName: {
    fontFamily: fonts.sansBold,
    fontSize: 12,
    lineHeight: 14,
    color: colors.signal,
    letterSpacing: -0.1,
    maxWidth: 108,
  },
  spaceCurrency: {
    marginTop: 1,
    fontFamily: fonts.sansBold,
    fontSize: 8.5,
    lineHeight: 10,
    letterSpacing: 0.7,
    color: colors.onDarkMuted,
  },
  spacer: {
    flex: 1,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  avatarText: {
    fontFamily: fonts.sansBold,
    fontSize: 10.5,
    color: colors.signal,
  },
})
