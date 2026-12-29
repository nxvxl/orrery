import { Pressable, StyleSheet } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Globe } from 'lucide-react-native'
import { useServerConfig } from '@/server/server-config'
import { colors, radius } from '@/theme/tokens'

/** Icon-only server settings shortcut anchored to the bottom-right of the auth page. */
export function ServerConnectionButton() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { serverUrl, isCustom } = useServerConfig()

  return (
    <Pressable
      testID="server-settings-button"
      accessibilityRole="button"
      accessibilityLabel={`Change server connection. Current server: ${serverUrl}${isCustom ? ' (custom)' : ''}`}
      hitSlop={8}
      onPress={() => router.push('/server-settings')}
      style={({ pressed }) => [
        styles.button,
        { bottom: insets.bottom + 16 },
        pressed && styles.pressed,
      ]}
    >
      <Globe color={colors.inkSoft} size={19} strokeWidth={1.9} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    right: 16,
    zIndex: 20,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    elevation: 3,
    shadowColor: colors.black,
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  pressed: {
    backgroundColor: colors.surfaceSoft,
    opacity: 0.85,
  },
})
