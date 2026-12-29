import { Link } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { StyleSheet, Text, View } from 'react-native'
import { PaperBackground } from '@/components/PaperBackground'
import { colors, fonts } from '@/theme/tokens'

export default function NotFoundScreen() {
  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StatusBar style="dark" />
      <View style={styles.content}>
        <Text style={styles.title}>Off course</Text>
        <Text style={styles.body}>The page you were looking for has drifted out of orbit.</Text>
        <Link href="/" style={styles.link}>
          Back to your ledger
        </Link>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 8,
  },
  title: {
    fontFamily: fonts.figureSemiBold,
    fontSize: 34,
    letterSpacing: -1.4,
    color: colors.ink,
  },
  body: {
    fontFamily: fonts.sans,
    fontSize: 12,
    color: colors.inkSoft,
    textAlign: 'center',
  },
  link: {
    marginTop: 10,
    fontFamily: fonts.sansBold,
    fontSize: 12,
    color: colors.ink,
    textDecorationLine: 'underline',
  },
})
