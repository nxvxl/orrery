import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { Redirect } from 'expo-router'
import { useSession } from '@/session/session-context'
import { colors, fonts } from '@/theme/tokens'

export default function IndexScreen() {
  const { status, activeSpace } = useSession()

  if (status === 'loading') {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.ink} />
        <Text style={styles.label}>Restoring your ledger…</Text>
      </View>
    )
  }

  if (status === 'unauthenticated') {
    return <Redirect href="/sign-in" />
  }

  if (!activeSpace) {
    return <Redirect href="/space/new" />
  }

  if (!activeSpace.onboarding_complete) {
    return <Redirect href="/onboarding" />
  }

  return <Redirect href="/overview" />
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: colors.canvas,
  },
  label: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: colors.inkSoft,
  },
})
