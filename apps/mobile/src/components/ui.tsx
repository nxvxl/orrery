import type { ReactNode } from 'react'
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native'
import { PaperBackground } from '@/components/PaperBackground'
import { colors, fonts, radius, spacing } from '@/theme/tokens'

type ButtonVariant = 'primary' | 'secondary' | 'accent' | 'dangerSoft' | 'ghost'

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  style,
  leftIcon,
  testID,
}: {
  title: string
  onPress: () => void
  variant?: ButtonVariant
  loading?: boolean
  disabled?: boolean
  style?: StyleProp<ViewStyle>
  leftIcon?: ReactNode
  testID?: string
}) {
  const isDisabled = disabled || loading
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        buttonVariants[variant],
        pressed && !isDisabled && styles.buttonPressed,
        isDisabled && styles.buttonDisabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'primary' ? colors.signal : colors.ink}
        />
      ) : (
        <>
          {leftIcon}
          <Text style={[styles.buttonText, buttonTextVariants[variant]]}>{title}</Text>
        </>
      )}
    </Pressable>
  )
}

const buttonVariants: Record<ButtonVariant, ViewStyle> = {
  primary: {
    backgroundColor: colors.carbon900,
    shadowColor: colors.black,
    shadowOpacity: 0.35,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  secondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  accent: {
    backgroundColor: colors.signal,
  },
  dangerSoft: {
    backgroundColor: colors.danger50,
    borderWidth: 1,
    borderColor: colors.danger100,
  },
  ghost: {
    backgroundColor: 'transparent',
  },
}

const buttonTextVariants: Record<ButtonVariant, { color: string }> = {
  primary: { color: colors.signal },
  secondary: { color: colors.ink },
  accent: { color: colors.carbon950 },
  dangerSoft: { color: colors.ink },
  ghost: { color: colors.ink },
}

export function PaperView({ children }: { children: ReactNode }) {
  return (
    <View style={styles.paper}>
      <PaperBackground />
      {children}
    </View>
  )
}

export function PageTitle({ title }: { title: string; subtitle?: ReactNode }) {
  return (
    <View style={styles.pageTitle}>
      <Text style={styles.pageTitleText} accessibilityRole="header">{title}</Text>
    </View>
  )
}

export function Panel({
  children,
  dark = false,
  style,
}: {
  children: ReactNode
  dark?: boolean
  style?: StyleProp<ViewStyle>
}) {
  return <View style={[styles.panel, dark && styles.panelDark, style]}>{children}</View>
}

export function TextField({
  label,
  error,
  hint,
  style,
  ...inputProps
}: TextInputProps & {
  label: ReactNode
  error?: string
  hint?: string
  style?: StyleProp<ViewStyle>
}) {
  return (
    <View style={[styles.fieldGroup, style]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        {...inputProps}
        accessibilityLabel={
          inputProps.accessibilityLabel ?? (typeof label === 'string' ? label : undefined)
        }
        placeholderTextColor={colors.inkFaint}
        style={[styles.input, error ? styles.inputError : null, inputProps.multiline && styles.inputMultiline]}
      />
      {error ? (
        <Text style={styles.fieldError} accessibilityRole="alert">
          • {error}
        </Text>
      ) : hint ? (
        <Text style={styles.fieldHint}>{hint}</Text>
      ) : null}
    </View>
  )
}

export function ErrorBanner({ message }: { message: string }) {
  if (!message) return null
  return (
    <View style={styles.errorBanner} accessibilityRole="alert">
      <Text style={styles.errorBannerText}>{message}</Text>
    </View>
  )
}

export function StatePanel({
  title,
  body,
  action,
}: {
  title: string
  body: string
  action?: ReactNode
}) {
  return (
    <Panel style={styles.statePanel}>
      <Text style={styles.stateTitle}>{title}</Text>
      <Text style={styles.stateBody}>{body}</Text>
      {action ? <View style={styles.stateAction}>{action}</View> : null}
    </Panel>
  )
}

export function Divider() {
  return <View style={styles.divider} />
}

export const sharedStyles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: 96,
  },
  authScrollContent: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: spacing.lg,
    paddingBottom: 30,
  },
  gapSm: { gap: spacing.sm },
  gapMd: { gap: spacing.md },
  gapLg: { gap: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center' },
  mutedText: {
    fontFamily: fonts.sans,
    fontSize: 11.5,
    lineHeight: 17,
    color: colors.inkSoft,
  },
})

const styles = StyleSheet.create({
  paper: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  pageTitle: {
    marginBottom: 14,
  },
  pageTitleText: {
    fontFamily: fonts.sansBold,
    fontSize: 26,
    lineHeight: 27,
    letterSpacing: -1.1,
    color: colors.ink,
  },
  pageSubtitle: {
    marginTop: 4,
    fontFamily: fonts.sans,
    fontSize: 11,
    lineHeight: 15,
    color: colors.inkSoft,
  },
  panel: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.panel,
    padding: 14,
  },
  panelDark: {
    backgroundColor: colors.carbon900,
    borderColor: 'rgba(10, 10, 10, 0.65)',
    padding: 16,
  },
  button: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radius.control,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  buttonPressed: {
    transform: [{ translateY: 1 }],
    opacity: 0.9,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    fontFamily: fonts.sansBold,
    fontSize: 12.5,
    letterSpacing: -0.05,
    textAlign: 'center',
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 9.5,
    lineHeight: 12,
    letterSpacing: 0.75,
    textTransform: 'uppercase',
    color: colors.inkSoft,
  },
  input: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    fontFamily: fonts.sans,
    fontSize: 13,
    color: colors.ink,
  },
  inputError: {
    borderColor: colors.danger600,
  },
  inputMultiline: {
    minHeight: 76,
    textAlignVertical: 'top',
  },
  fieldHint: {
    fontFamily: fonts.sans,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.inkSoft,
  },
  fieldError: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.danger700,
  },
  errorBanner: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: 'rgba(26, 26, 26, 0.22)',
    backgroundColor: colors.danger50,
  },
  errorBannerText: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 12,
    lineHeight: 17,
    color: colors.danger700,
  },
  statePanel: {
    alignItems: 'flex-start',
    padding: 18,
    gap: 8,
  },
  stateTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 17,
    lineHeight: 21,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  stateBody: {
    fontFamily: fonts.sans,
    fontSize: 12,
    lineHeight: 18,
    color: colors.inkSoft,
  },
  stateAction: {
    alignSelf: 'stretch',
    marginTop: 8,
  },
  divider: {
    height: 1,
    backgroundColor: colors.line,
  },
})
