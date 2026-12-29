import type { ReactNode } from 'react'
import { useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ChevronLeft, X } from 'lucide-react-native'
import { OfflineBanner } from '@/components/OfflineBanner'
import { colors, fonts, radius } from '@/theme/tokens'

export function StackHeader({
  title,
  right,
  close = false,
  onBack,
}: {
  title: string
  subtitle?: string
  right?: ReactNode
  close?: boolean
  onBack?: () => void
}) {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const Icon = close ? X : ChevronLeft

  return (
    <View style={[styles.wrap, { paddingTop: insets.top + 6 }]}>
      <StatusBar style="light" />
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={close ? 'Close' : 'Back'}
          onPress={onBack ?? (() => router.back())}
          style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
        >
          <Icon color={colors.signal} size={19} strokeWidth={2.2} />
        </Pressable>
        <View style={styles.titleWrap}>
          <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
        </View>
        {right ?? <View style={styles.iconSpacer} />}
      </View>
      <OfflineBanner variant="dark" />
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.carbon950,
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  row: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  iconSpacer: {
    width: 36,
    height: 36,
  },
  pressed: {
    opacity: 0.75,
  },
  titleWrap: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    lineHeight: 18,
    letterSpacing: -0.35,
    color: colors.signal,
  },
  subtitle: {
    marginTop: 1,
    fontFamily: fonts.sansSemiBold,
    fontSize: 9,
    lineHeight: 11,
    color: 'rgba(255,255,255,0.55)',
  },
})
