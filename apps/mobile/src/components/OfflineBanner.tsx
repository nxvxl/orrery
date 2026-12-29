import { StyleSheet, Text, View } from 'react-native'
import { useNetworkState } from 'expo-network'
import { WifiOff } from 'lucide-react-native'
import { colors, fonts, radius, spacing } from '@/theme/tokens'

/** Device-level offline notice; API failures still show explicit retry states. */
export function OfflineBanner({ variant = 'paper' }: { variant?: 'paper' | 'dark' }) {
  const network = useNetworkState()
  const offline = network.isConnected === false
  if (!offline) return null

  const dark = variant === 'dark'
  return (
    <View
      style={[styles.base, dark ? styles.dark : styles.paper]}
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
    >
      <WifiOff color={dark ? 'rgba(255,255,255,0.78)' : colors.inkSoft} size={14} strokeWidth={2} />
      <Text style={[styles.text, dark ? styles.textDark : styles.textPaper]}>
        You're offline — live data is unavailable. Entries need a connection.
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  paper: {
    marginBottom: spacing.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceSoft,
  },
  dark: {
    marginTop: 7,
    paddingTop: 7,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.12)',
  },
  text: {
    flex: 1,
    fontFamily: fonts.sansSemiBold,
    fontSize: 10.5,
    lineHeight: 15,
  },
  textPaper: {
    color: colors.inkSoft,
  },
  textDark: {
    color: 'rgba(255,255,255,0.72)',
  },
})
