import { Redirect } from 'expo-router'
import { Tabs } from 'expo-router/js-tabs'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  ArrowLeftRight,
  Gem,
  LayoutDashboard,
  Settings,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native'
import { useSession } from '@/session/session-context'
import { colors, fonts } from '@/theme/tokens'

const TAB_ICONS: Record<string, LucideIcon> = {
  overview: LayoutDashboard,
  activity: ArrowLeftRight,
  accounts: Wallet,
  assets: Gem,
  more: Settings,
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets()
  const { status, activeSpace } = useSession()

  if (status === 'loading') {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.ink} />
      </View>
    )
  }
  if (status === 'unauthenticated') return <Redirect href="/sign-in" />
  if (!activeSpace || !activeSpace.onboarding_complete) {
    return <Redirect href="/onboarding" />
  }

  return (
    <Tabs
      backBehavior="history"
      screenOptions={({ route }) => {
        const Icon = TAB_ICONS[route.name] ?? LayoutDashboard
        return {
          headerShown: false,
          tabBarActiveTintColor: colors.signal,
          tabBarInactiveTintColor: 'rgba(255,255,255,0.58)',
          tabBarStyle: {
            backgroundColor: colors.carbon950,
            borderTopWidth: 1,
            borderTopColor: 'rgba(255,255,255,0.08)',
            height: 60 + insets.bottom,
            paddingTop: 5,
            paddingBottom: insets.bottom + 6,
            paddingHorizontal: 4,
            elevation: 0,
          },
          tabBarLabelStyle: {
            fontFamily: fonts.sansSemiBold,
            fontSize: 9.5,
            marginTop: 2,
          },
          tabBarItemStyle: {
            paddingVertical: 0,
          },
          tabBarIcon: ({ focused, color }) => (
            <View style={[styles.iconWrap, focused && styles.iconWrapActive]}>
              <Icon color={focused ? colors.carbon950 : color} size={17} strokeWidth={2} />
            </View>
          ),
        }
      }}
    >
      <Tabs.Screen name="overview" options={{ title: 'Overview' }} />
      <Tabs.Screen name="activity" options={{ title: 'Activity' }} />
      <Tabs.Screen name="accounts" options={{ title: 'Accounts' }} />
      <Tabs.Screen name="assets" options={{ title: 'Assets' }} />
      <Tabs.Screen name="more" options={{ title: 'Settings' }} />
    </Tabs>
  )
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.canvas,
  },
  iconWrap: {
    width: 38,
    height: 26,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapActive: {
    backgroundColor: colors.signal,
  },
})
