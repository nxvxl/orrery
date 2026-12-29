import { Redirect, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Check, ChevronRight, Plus, Settings, X } from 'lucide-react-native'
import { BrandMark } from '@/components/BrandMark'
import { PaperBackground } from '@/components/PaperBackground'
import { Panel } from '@/components/ui'
import { initialsOf } from '@/lib/format'
import { useSession } from '@/session/session-context'
import { colors, fonts, radius, spacing } from '@/theme/tokens'

export default function SpaceSwitcherScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { status, spaces, activeSpaceId, selectSpace } = useSession()

  if (status === 'unauthenticated') return <Redirect href="/sign-in" />

  function choose(spaceId: string) {
    selectSpace(spaceId)
    router.replace('/')
  }

  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StatusBar style="light" />
      <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
        <BrandMark size={28} />
        <Text style={styles.headerTitle}>Your spaces</Text>
        <View style={{ flex: 1 }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close space switcher"
          onPress={() => router.back()}
          style={styles.closeButton}
        >
          <X color={colors.signal} size={18} strokeWidth={2.2} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.micro}>
          {spaces.length} {spaces.length === 1 ? 'SPACE' : 'SPACES'} · ONE LEDGER EACH
        </Text>

        <Panel style={styles.listPanel}>
          {spaces.map((space, index) => {
            const active = space.id === activeSpaceId
            const currency = space.base_currency ?? 'No currency'
            const role = space.role.charAt(0).toUpperCase() + space.role.slice(1)
            return (
              <Pressable
                key={space.id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => choose(space.id)}
                style={({ pressed }) => [
                  styles.row,
                  active && styles.rowActive,
                  index > 0 && styles.rowDivider,
                  pressed && styles.rowPressed,
                ]}
              >
                <View style={styles.mark}>
                  <Text style={styles.markText}>{initialsOf(space.name).slice(0, 2)}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {space.name}
                  </Text>
                  <Text style={styles.meta} numberOfLines={1}>
                    {currency} · {role}
                    {space.onboarding_complete ? '' : ' · Setup needed'}
                  </Text>
                </View>
                {active ? (
                  <Check color={colors.ink} size={16} strokeWidth={2.2} />
                ) : (
                  <ChevronRight color={colors.inkFaint} size={16} />
                )}
              </Pressable>
            )
          })}
        </Panel>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/space/new')}
          style={({ pressed }) => [styles.dashedButton, pressed && styles.rowPressed]}
        >
          <Plus color={colors.inkSoft} size={16} strokeWidth={2.2} />
          <Text style={styles.dashedButtonText}>Create a new space</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/space-settings')}
          style={({ pressed }) => [styles.linkRow, pressed && styles.rowPressed]}
        >
          <Settings color={colors.inkSoft} size={15} strokeWidth={2} />
          <Text style={styles.linkText}>Space settings &amp; members</Text>
          <ChevronRight color={colors.inkFaint} size={15} />
        </Pressable>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  header: {
    backgroundColor: colors.carbon950,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    letterSpacing: -0.35,
    color: colors.signal,
  },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  micro: {
    fontFamily: fonts.sansBold,
    fontSize: 9,
    letterSpacing: 1.2,
    color: colors.inkFaint,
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
  rowActive: {
    backgroundColor: colors.surfaceSoft,
  },
  rowPressed: {
    opacity: 0.8,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  mark: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    backgroundColor: colors.carbon900,
  },
  markText: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    color: colors.signal,
  },
  name: {
    fontFamily: fonts.sansBold,
    fontSize: 12.5,
    letterSpacing: -0.15,
    color: colors.ink,
  },
  meta: {
    marginTop: 2,
    fontFamily: fonts.sans,
    fontSize: 10,
    color: colors.inkSoft,
  },
  dashedButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radius.control,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.lineStrong,
  },
  dashedButtonText: {
    fontFamily: fonts.sansBold,
    fontSize: 11.5,
    color: colors.inkSoft,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 42,
    paddingHorizontal: 12,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  linkText: {
    flex: 1,
    fontFamily: fonts.sansBold,
    fontSize: 11.5,
    color: colors.ink,
  },
  note: {
    fontFamily: fonts.sans,
    fontSize: 10,
    lineHeight: 15,
    color: colors.inkFaint,
    paddingHorizontal: 2,
  },
})
