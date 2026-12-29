import { Pressable, StyleSheet } from 'react-native'
import { useRouter } from 'expo-router'
import { Plus } from 'lucide-react-native'
import { colors, radius } from '@/theme/tokens'

/** Global quick-add button positioned above the bottom tab bar. */
export function FloatingAddButton() {
  const router = useRouter()

  return (
    <Pressable
      testID="floating-add-button"
      accessibilityRole="button"
      accessibilityLabel="Add transaction"
      hitSlop={6}
      onPress={() => router.push('/transaction/new')}
      style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
    >
      <Plus color={colors.signal} size={24} strokeWidth={2.5} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    zIndex: 30,
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.panel,
    borderWidth: 1,
    borderColor: colors.carbon950,
    backgroundColor: colors.carbon900,
    elevation: 8,
    shadowColor: colors.black,
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  fabPressed: {
    transform: [{ translateY: 2 }],
    opacity: 0.9,
    shadowOpacity: 0.18,
    elevation: 3,
  },
})
