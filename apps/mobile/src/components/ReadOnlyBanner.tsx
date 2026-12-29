import { StyleSheet, Text, View } from 'react-native'
import { Lock } from 'lucide-react-native'
import { colors, fonts, radius, spacing } from '@/theme/tokens'

export function ReadOnlyBanner({
  message = 'You can read this space. Ask the owner if you need to record or change entries.',
}: {
  message?: string
}) {
  return (
    <View style={styles.banner} accessibilityRole="text">
      <Lock color={colors.inkSoft} size={14} strokeWidth={1.9} />
      <View style={styles.textWrap}>
        <Text style={styles.title}>Viewer access</Text>
        <Text style={styles.body}>{message}</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    marginBottom: spacing.md,
    padding: 10,
    borderRadius: radius.panel,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceSoft,
  },
  textWrap: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    lineHeight: 15,
    color: colors.ink,
  },
  body: {
    marginTop: 1,
    fontFamily: fonts.sans,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.inkSoft,
  },
})
