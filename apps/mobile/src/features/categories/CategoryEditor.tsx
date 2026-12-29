import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'expo-router'
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Archive, ArchiveRestore, ChevronDown, Trash2 } from 'lucide-react-native'
import { ApiError, type CategoryKind } from '@orrery/api-client'
import { PaperBackground } from '@/components/PaperBackground'
import { SelectionModal, type SelectionOption } from '@/components/SelectionModal'
import { StackHeader } from '@/components/StackHeader'
import { Button, ErrorBanner } from '@/components/ui'
import { api } from '@/lib/api'
import { messageForApiError } from '@/lib/errors'
import { useSession } from '@/session/session-context'
import { colors, fonts, radius, spacing } from '@/theme/tokens'

export function CategoryEditor({ categoryId }: { categoryId?: string }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const insets = useSafeAreaInsets()
  const { activeSpace } = useSession()
  const spaceId = activeSpace?.id
  const isEditing = Boolean(categoryId)

  const categoriesQuery = useQuery({
    queryKey: ['categories', spaceId, 'all'],
    enabled: Boolean(spaceId),
    queryFn: () => {
      if (!spaceId) throw new Error('No active space')
      return api.listCategories(spaceId, true)
    },
  })
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data])
  const existing = categories.find((category) => category.id === categoryId)

  const [name, setName] = useState('')
  const [kind, setKind] = useState<CategoryKind>('expense')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [busyAction, setBusyAction] = useState<'archive' | 'delete' | 'reassign' | null>(null)
  const [reassignRequired, setReassignRequired] = useState(false)
  const [reassignMessage, setReassignMessage] = useState('')
  const [reassignTarget, setReassignTarget] = useState<string | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const initialized = useRef(false)

  useEffect(() => {
    if (isEditing && existing && !initialized.current) {
      initialized.current = true
      setName(existing.name)
      setKind(existing.kind)
    }
  }, [existing, isEditing])

  const reassignOptions: SelectionOption[] = useMemo(
    () =>
      categories
        .filter(
          (category) =>
            existing &&
            category.kind === existing.kind &&
            !category.archived_at &&
            category.id !== existing.id,
        )
        .map((category) => ({
          value: category.id,
          label: category.name,
          sub: category.is_default ? 'Default category' : 'Custom category',
        })),
    [categories, existing],
  )
  const selectedReplacement = reassignOptions.find((option) => option.value === reassignTarget)

  async function invalidateCategoryQueries() {
    if (!spaceId) return
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['categories', spaceId] }),
      queryClient.invalidateQueries({ queryKey: ['transactions', spaceId] }),
      queryClient.invalidateQueries({ queryKey: ['transaction', spaceId] }),
      queryClient.invalidateQueries({ queryKey: ['overview', spaceId] }),
    ])
  }

  function goBackToCategories() {
    if (router.canGoBack()) router.back()
    else router.replace('/categories')
  }

  async function handleSubmit() {
    if (submitting || !spaceId) return
    const trimmed = name.trim()
    const nextErrors: Record<string, string> = {}
    if (!trimmed) nextErrors.name = 'Enter a category name.'
    else if (trimmed.length > 60) nextErrors.name = 'Name must be at most 60 characters.'
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setSubmitting(true)
    setErrors({})
    setFormError('')
    try {
      if (categoryId) {
        await api.updateCategory(spaceId, categoryId, { name: trimmed })
      } else {
        await api.createCategory(spaceId, { name: trimmed, kind })
      }
      await invalidateCategoryQueries()
      goBackToCategories()
    } catch (caught) {
      if (caught instanceof ApiError) {
        const fieldErrors: Record<string, string> = {}
        for (const detail of caught.details) fieldErrors[detail.field] = detail.message
        setErrors(fieldErrors)
        setFormError(
          caught.code === 'network_error'
            ? messageForApiError(caught, 'Could not save this category.')
            : caught.message,
        )
      } else {
        setFormError('Could not save this category. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  async function handleArchive() {
    if (!spaceId || !categoryId || !existing || busyAction) return
    const nextArchived = !existing.archived_at
    setBusyAction('archive')
    setFormError('')
    try {
      await api.setCategoryArchived(spaceId, categoryId, nextArchived)
      await invalidateCategoryQueries()
    } catch (caught) {
      setFormError(messageForApiError(caught, 'Could not update this category.'))
    } finally {
      setBusyAction(null)
    }
  }

  async function performDelete() {
    if (!spaceId || !categoryId || busyAction) return
    setBusyAction('delete')
    setFormError('')
    try {
      await api.deleteCategory(spaceId, categoryId)
      await invalidateCategoryQueries()
      goBackToCategories()
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'category_in_use') {
        setReassignRequired(true)
        setReassignMessage(
          caught.details[0]?.message ??
            caught.message ??
            'This category is used by existing transactions. Choose a replacement before deleting.',
        )
      } else if (caught instanceof ApiError && caught.code === 'category_is_default') {
        setFormError('Default categories cannot be deleted. You can rename or archive this category instead.')
      } else {
        setFormError(messageForApiError(caught, 'Could not delete this category.'))
      }
    } finally {
      setBusyAction(null)
    }
  }

  async function performReassignDelete() {
    if (!spaceId || !categoryId || !reassignTarget || busyAction) return
    setBusyAction('reassign')
    setFormError('')
    setErrors({})
    try {
      await api.deleteCategory(spaceId, categoryId, reassignTarget)
      await invalidateCategoryQueries()
      goBackToCategories()
    } catch (caught) {
      if (caught instanceof ApiError) {
        const fieldErrors: Record<string, string> = {}
        for (const detail of caught.details) fieldErrors[detail.field] = detail.message
        setErrors(fieldErrors)
        setFormError(messageForApiError(caught, 'Could not reassign and delete this category.'))
      } else {
        setFormError('Could not reassign and delete this category. Please try again.')
      }
    } finally {
      setBusyAction(null)
    }
  }

  function confirmDelete() {
    if (!existing) return
    Alert.alert(
      'Delete category?',
      `Delete “${existing.name}”? If transactions use it, you will choose a replacement category before deletion.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void performDelete() },
      ],
    )
  }

  const loadingExisting = isEditing && categoriesQuery.isLoading
  const missingExisting = isEditing && categoriesQuery.isSuccess && !existing

  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StackHeader
        title={isEditing ? 'Edit category' : 'New category'}
        subtitle={`${activeSpace?.name ?? 'Space'} · ${kind === 'income' ? 'income' : 'expense'}`}
        close={!isEditing}
        onBack={goBackToCategories}
      />

      {loadingExisting ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.ink} />
          <Text style={styles.muted}>Loading category…</Text>
        </View>
      ) : missingExisting ? (
        <View style={styles.center}>
          <ErrorBanner message="This category could not be found. It may have been deleted." />
          <Button
            title="Back to categories"
            variant="secondary"
            onPress={() => router.replace('/categories')}
            style={{ marginTop: 10, alignSelf: 'stretch' }}
          />
        </View>
      ) : (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <ErrorBanner message={formError} />

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Category name</Text>
              <TextInput
                value={name}
                onChangeText={(value) => {
                  setName(value)
                  if (errors.name) setErrors((current) => ({ ...current, name: '' }))
                }}
                placeholder="e.g. Clothes"
                placeholderTextColor={colors.inkFaint}
                maxLength={60}
                style={[styles.input, errors.name && styles.fieldErrorBorder]}
              />
              {errors.name ? <Text style={styles.errorText}>• {errors.name}</Text> : null}
            </View>

            {isEditing ? (
              <View style={styles.fixedKind}>
                <Text style={styles.label}>Kind</Text>
                <View style={styles.fixedKindRow}>
                  <Text style={styles.fixedKindTitle}>
                    {kind === 'income' ? 'Income category' : 'Expense category'}
                  </Text>
                  <View style={styles.fixedChip}>
                    <Text style={styles.fixedChipText}>FIXED</Text>
                  </View>
                </View>
                <Text style={styles.helper}>
                  A category's kind is fixed at creation. Create a new category if you need the
                  other kind.
                </Text>
              </View>
            ) : (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Kind</Text>
                <View style={styles.segmented}>
                  {(['expense', 'income'] as const).map((value) => {
                    const selected = kind === value
                    return (
                      <Pressable
                        key={value}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => setKind(value)}
                        style={[styles.segment, selected && styles.segmentActive]}
                      >
                        <Text
                          style={[styles.segmentText, selected && styles.segmentTextActive]}
                        >
                          {value === 'expense' ? 'Expense' : 'Income'}
                        </Text>
                      </Pressable>
                    )
                  })}
                </View>
                {errors.kind ? <Text style={styles.errorText}>• {errors.kind}</Text> : null}
              </View>
            )}

            {existing && existing.archived_at ? (
              <View style={styles.archivedNote}>
                <Text style={styles.archivedNoteTitle}>ARCHIVED</Text>
                <Text style={styles.helper}>
                  Hidden from new and reassigned transactions, but kept intact on historical
                  entries and reports. Unarchive to use it again.
                </Text>
              </View>
            ) : null}

            {reassignRequired ? (
              <View style={styles.reassignPanel}>
                <Text style={styles.reassignTitle}>Choose a replacement category</Text>
                <Text style={styles.helper}>{reassignMessage}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setPickerOpen(true)}
                  style={[
                    styles.selectField,
                    errors.reassign_to_category_id && styles.fieldErrorBorder,
                  ]}
                >
                  <Text
                    style={[
                      styles.selectText,
                      !selectedReplacement && styles.selectPlaceholder,
                    ]}
                    numberOfLines={1}
                  >
                    {selectedReplacement?.label ?? 'Select an active same-kind category'}
                  </Text>
                  <ChevronDown color={colors.inkFaint} size={16} />
                </Pressable>
                {errors.reassign_to_category_id ? (
                  <Text style={styles.errorText}>• {errors.reassign_to_category_id}</Text>
                ) : null}
                {reassignOptions.length === 0 ? (
                  <Text style={styles.helper}>
                    No other active category of this kind exists. Cancel and archive this category
                    instead, or create another category first.
                  </Text>
                ) : null}
                <Button
                  title="Move transactions & delete"
                  variant="dangerSoft"
                  loading={busyAction === 'reassign'}
                  disabled={!reassignTarget || busyAction !== null}
                  onPress={() => void performReassignDelete()}
                />
              </View>
            ) : null}

            {existing ? (
              <View style={styles.manageActions}>
                <Button
                  title={existing.archived_at ? 'Unarchive category' : 'Archive category'}
                  variant="secondary"
                  loading={busyAction === 'archive'}
                  disabled={busyAction !== null && busyAction !== 'archive'}
                  onPress={() => void handleArchive()}
                  leftIcon={
                    existing.archived_at ? (
                      <ArchiveRestore color={colors.ink} size={16} strokeWidth={2} />
                    ) : (
                      <Archive color={colors.ink} size={16} strokeWidth={2} />
                    )
                  }
                />
                {!existing.is_default ? (
                  <Button
                    title="Delete category"
                    variant="dangerSoft"
                    loading={busyAction === 'delete'}
                    disabled={busyAction !== null && busyAction !== 'delete'}
                    onPress={confirmDelete}
                    leftIcon={<Trash2 color={colors.ink} size={16} strokeWidth={2} />}
                  />
                ) : null}
                <Text style={styles.helper}>
                  {existing.is_default
                    ? 'Default categories can be renamed or archived, never deleted.'
                    : 'Deleting a custom category in use moves its transactions to a replacement category of the same kind.'}
                </Text>
              </View>
            ) : null}
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
            <Button
              title={isEditing ? 'Save changes' : 'Add category'}
              onPress={() => void handleSubmit()}
              loading={submitting}
              disabled={busyAction !== null}
            />
          </View>
        </KeyboardAvoidingView>
      )}

      <SelectionModal
        visible={pickerOpen}
        title="Replacement category"
        options={reassignOptions}
        selected={reassignTarget}
        onClose={() => setPickerOpen(false)}
        onSelect={(value) => {
          setReassignTarget(value)
          if (errors.reassign_to_category_id) {
            setErrors((current) => ({ ...current, reassign_to_category_id: '' }))
          }
        }}
        emptyText="No other active category of this kind exists."
      />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  flex: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: 10,
  },
  muted: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: colors.inkSoft,
  },
  content: {
    padding: spacing.lg,
    gap: 14,
    paddingBottom: spacing.xl,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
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
  fieldErrorBorder: {
    borderColor: colors.danger600,
  },
  errorText: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.danger700,
  },
  helper: {
    fontFamily: fonts.sans,
    fontSize: 10.5,
    lineHeight: 15.5,
    color: colors.inkSoft,
  },
  segmented: {
    flexDirection: 'row',
    padding: 2,
    gap: 2,
    borderRadius: radius.control,
    backgroundColor: colors.surfaceMuted,
  },
  segment: {
    flex: 1,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 4,
  },
  segmentActive: {
    backgroundColor: colors.carbon900,
  },
  segmentText: {
    fontFamily: fonts.sansBold,
    fontSize: 11.5,
    color: colors.inkSoft,
  },
  segmentTextActive: {
    color: colors.signal,
  },
  fixedKind: {
    padding: 12,
    gap: 5,
    borderRadius: radius.panel,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceSoft,
  },
  fixedKindRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fixedKindTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 13,
    color: colors.ink,
  },
  fixedChip: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: radius.chip,
    backgroundColor: colors.surfaceMuted,
  },
  fixedChipText: {
    fontFamily: fonts.sansBold,
    fontSize: 7.5,
    letterSpacing: 0.5,
    color: colors.inkSoft,
  },
  archivedNote: {
    padding: 12,
    gap: 4,
    borderRadius: radius.panel,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceSoft,
  },
  archivedNoteTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 8.5,
    letterSpacing: 1.1,
    color: colors.inkFaint,
  },
  reassignPanel: {
    padding: 12,
    gap: 8,
    borderRadius: radius.panel,
    borderWidth: 1,
    borderColor: 'rgba(163, 58, 44, 0.25)',
    backgroundColor: colors.expenseSoft,
  },
  reassignTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 13,
    letterSpacing: -0.2,
    color: colors.ink,
  },
  selectField: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  selectText: {
    flex: 1,
    fontFamily: fonts.sansSemiBold,
    fontSize: 12,
    color: colors.ink,
  },
  selectPlaceholder: {
    color: colors.inkFaint,
    fontFamily: fonts.sans,
  },
  manageActions: {
    gap: 8,
    marginTop: 2,
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.surfaceSoft,
  },
})
