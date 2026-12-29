import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Check, X } from 'lucide-react-native'
import { colors, fonts, radius, spacing } from '@/theme/tokens'

export type SelectionOption = {
  value: string
  label: string
  sub?: string
}

export function SelectionModal({
  visible,
  title,
  options,
  selected,
  onSelect,
  onClose,
  emptyText = 'Nothing to choose yet.',
}: {
  visible: boolean
  title: string
  options: SelectionOption[]
  selected?: string | null
  onSelect: (value: string) => void
  onClose: () => void
  emptyText?: string
}) {
  const insets = useSafeAreaInsets()

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close picker" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]}>
          <View style={styles.handle} />
          <View style={styles.head}>
            <Text style={styles.title}>{title}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={onClose}
              style={styles.close}
            >
              <X color={colors.ink} size={17} strokeWidth={2.2} />
            </Pressable>
          </View>
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {options.length === 0 ? (
              <Text style={styles.empty}>{emptyText}</Text>
            ) : (
              options.map((option) => {
                const active = option.value === selected
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      onSelect(option.value)
                      onClose()
                    }}
                    style={({ pressed }) => [
                      styles.row,
                      active && styles.rowActive,
                      pressed && styles.rowPressed,
                    ]}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.rowLabel} numberOfLines={1}>
                        {option.label}
                      </Text>
                      {option.sub ? (
                        <Text style={styles.rowSub} numberOfLines={1}>
                          {option.sub}
                        </Text>
                      ) : null}
                    </View>
                    {active ? <Check color={colors.ink} size={17} strokeWidth={2.2} /> : null}
                  </Pressable>
                )
              })
            )}
          </ScrollView>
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
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  title: {
    fontFamily: fonts.sansBold,
    fontSize: 18,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  close: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    maxHeight: 420,
  },
  listContent: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 54,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: radius.control,
  },
  rowActive: {
    backgroundColor: colors.surfaceSoft,
  },
  rowPressed: {
    opacity: 0.75,
  },
  rowLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 12.5,
    color: colors.ink,
  },
  rowSub: {
    marginTop: 2,
    fontFamily: fonts.sans,
    fontSize: 10,
    color: colors.inkSoft,
  },
  empty: {
    padding: 18,
    textAlign: 'center',
    fontFamily: fonts.sans,
    fontSize: 12,
    color: colors.inkSoft,
  },
})
