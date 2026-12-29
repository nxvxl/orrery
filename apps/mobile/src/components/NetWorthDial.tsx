import { StyleSheet, Text, View } from 'react-native'
import Svg, { Circle, G } from 'react-native-svg'
import { formatPercent } from '@/lib/format'
import { colors, fonts } from '@/theme/tokens'

export function NetWorthDial({
  accountsTotal,
  assetsTotal,
  size = 104,
}: {
  accountsTotal: number
  assetsTotal: number
  size?: number
}) {
  const positiveAccounts = Math.max(accountsTotal, 0)
  const positiveAssets = Math.max(assetsTotal, 0)
  const gross = positiveAccounts + positiveAssets
  const accountsShare = gross > 0 ? positiveAccounts / gross : 1
  const assetsShare = gross > 0 ? positiveAssets / gross : 0
  const radius = 42
  const circumference = 2 * Math.PI * radius
  const gap = gross > 0 ? 4 : 0
  const accountsLength = Math.max(accountsShare * circumference - gap, 0)
  const assetsLength = Math.max(assetsShare * circumference - gap, 0)

  return (
    <View
      style={{ width: size, height: size }}
      accessibilityRole="image"
      accessibilityLabel={`Net worth mix: accounts ${formatPercent(accountsShare * 100)}, assets ${formatPercent(assetsShare * 100)}`}
    >
      <Svg width={size} height={size} viewBox="0 0 120 120" fill="none">
        <Circle
          cx="60"
          cy="60"
          r="54"
          stroke="#ffffff"
          strokeOpacity={0.26}
          strokeWidth={1}
          strokeDasharray="2 6"
        />
        <Circle cx="60" cy="60" r={radius} stroke="#ffffff" strokeOpacity={0.1} strokeWidth={9} />
        <G transform="rotate(-90 60 60)">
          {accountsShare > 0 ? (
            <Circle
              cx="60"
              cy="60"
              r={radius}
              stroke={colors.accountsBright}
              strokeWidth={9}
              strokeDasharray={[accountsLength, circumference]}
            />
          ) : null}
          {assetsShare > 0 ? (
            <Circle
              cx="60"
              cy="60"
              r={radius}
              stroke={colors.assetsBright}
              strokeWidth={9}
              strokeDasharray={[assetsLength, circumference]}
              strokeDashoffset={-(accountsShare * circumference)}
            />
          ) : null}
        </G>
      </Svg>
      <View style={styles.center} pointerEvents="none">
        <Text style={styles.pct}>{formatPercent(assetsShare * 100)}</Text>
        <Text style={styles.label}>ASSETS</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  center: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pct: {
    fontFamily: fonts.figureSemiBold,
    fontSize: 18,
    lineHeight: 19,
    letterSpacing: -0.5,
    color: colors.assetsBright,
  },
  label: {
    marginTop: 3,
    fontFamily: fonts.sansBold,
    fontSize: 6,
    lineHeight: 8,
    letterSpacing: 0.6,
    textAlign: 'center',
    color: 'rgba(255,255,255,0.58)',
  },
})
