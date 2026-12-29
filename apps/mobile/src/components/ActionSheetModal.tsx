import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { X } from 'lucide-react-native'
import { colors, fonts, radius, spacing } from '@/theme/tokens'

export type ActionSheetOption = {
  label: string
  sub?: string
  destructive?: boolean
  disabled?: boolean
  onPress: () => void
}

export function ActionSheetModal({
  visible,
  title,
  subtitle,
  options,
  onClose,
}: {
  visible: boolean
  title: string
  subtitle?: string
  options: ActionSheetOption[]
  onClose: () => void
}) {
  const insets = useSafeAreaInsets()

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close actions" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]}>
          <View style={styles.handle} />
          <View style={styles.head}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title} numberOfLines={2}>
                {title}
              </Text>
              {subtitle ? (
                <Text style={styles.subtitle} numberOfLines={2}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={onClose}
              style={styles.close}
            >
              <X color={colors.ink} size={17} strokeWidth={2.2} />
            </Pressable>
          </View>
          <View style={styles.options}>
            {options.map((option) => (
              <Pressable
                key={option.label}
                accessibilityRole="button"
                accessibilityState={{ disabled: option.disabled }}
                disabled={option.disabled}
                onPress={() => {
                  onClose()
                  option.onPress()
                }}
                style={({ pressed }) => [
                  styles.option,
                  option.destructive && styles.optionDestructive,
                  pressed && styles.optionPressed,
                  option.disabled && { opacity: 0.5 },
                ]}
              >
                <Text
                  style={[styles.optionLabel, option.destructive && styles.optionLabelDestructive]}
                >
                  {option.label}
                </Text>
                {option.sub ? <Text style={styles.optionSub}>{option.sub}</Text> : null}
              </Pressable>
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={({ pressed }) => [styles.cancel, pressed && styles.optionPressed]}
          >
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  scrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.scrim,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.panel,
    borderTopRightRadius: radius.panel,
    borderTopWidth: 1,
    borderColor: colors.line,
    paddingTop: 4,
  },
  handle: {
    width: 34,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.lineStrong,
    opacity: 0.55,
    alignSelf: 'center',
    marginTop: 7,
    marginBottom: 3,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  title: {
    fontFamily: fonts.sansBold,
    fontSize: 17,
    lineHeight: 21,
    letterSpacing: -0.4,
    color: colors.ink,
  },
  subtitle: {
    marginTop: 2,
    fontFamily: fonts.sans,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.inkSoft,
  },
  close: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  options: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    gap: 2,
  },
  option: {
    minHeight: 52,
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radius.control,
  },
  optionDestructive: {
    backgroundColor: colors.danger50,
  },
  optionPressed: {
    opacity: 0.75,
  },
  optionLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 13,
    color: colors.ink,
  },
  optionLabelDestructive: {
    color: colors.danger700,
  },
  optionSub: {
    marginTop: 2,
    fontFamily: fonts.sans,
    fontSize: 10.5,
    color: colors.inkSoft,
  },
  cancel: {
    marginTop: spacing.sm,
    marginHorizontal: spacing.lg,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceSoft,
  },
  cancelText: {
    fontFamily: fonts.sansBold,
    fontSize: 12,
    color: colors.ink,
  },
})
