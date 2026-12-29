import { useMemo, useState } from 'react'
import { useRouter } from 'expo-router'
import { useQuery } from '@tanstack/react-query'
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { ChevronRight, Plus } from 'lucide-react-native'
import { ApiError, type CategoryKind } from '@orrery/api-client'
import { CategoryGlyph } from '@/components/Glyphs'
import { PaperBackground } from '@/components/PaperBackground'
import { ReadOnlyBanner } from '@/components/ReadOnlyBanner'
import { StackHeader } from '@/components/StackHeader'
import { Button, ErrorBanner, Panel } from '@/components/ui'
import { api } from '@/lib/api'
import { messageForApiError } from '@/lib/errors'
import { useSession } from '@/session/session-context'
import { colors, fonts, radius, spacing } from '@/theme/tokens'

export default function CategoriesScreen() {
  const router = useRouter()
  const { activeSpace } = useSession()
  const spaceId = activeSpace?.id
  const canEdit = activeSpace?.role !== 'viewer'
  const [kind, setKind] = useState<CategoryKind>('expense')

  const categoriesQuery = useQuery({
    queryKey: ['categories', spaceId, 'all'],
    enabled: Boolean(spaceId),
    queryFn: () => {
      if (!spaceId) throw new Error('No active space')
      return api.listCategories(spaceId, true)
    },
  })

  const categories = categoriesQuery.data ?? []
  const ofKind = useMemo(
    () => categories.filter((category) => category.kind === kind),
    [categories, kind],
  )
  const active = ofKind.filter((category) => !category.archived_at)
  const archived = ofKind.filter((category) => category.archived_at)

  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StackHeader
        title="Categories"
        subtitle={`${activeSpace?.name ?? 'Space'} · income & expense labels`}
        onBack={() => {
          if (router.canGoBack()) router.back()
          else router.replace('/more')
        }}
        right={
          canEdit ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add category"
              onPress={() => router.push('/category/new')}
              style={styles.headerButton}
            >
              <Plus color={colors.signal} size={18} strokeWidth={2.4} />
            </Pressable>
          ) : undefined
        }
      />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={categoriesQuery.isRefetching && !categoriesQuery.isLoading}
            onRefresh={() => void categoriesQuery.refetch()}
            tintColor={colors.ink}
          />
        }
      >
        {!canEdit ? <ReadOnlyBanner /> : null}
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
                <Text style={[styles.segmentText, selected && styles.segmentTextActive]}>
                  {value === 'expense' ? 'Expense' : 'Income'}
                </Text>
              </Pressable>
            )
          })}
        </View>

        {categoriesQuery.isLoading ? (
          <Panel style={styles.statePanel}>
            <ActivityIndicator color={colors.ink} />
            <Text style={styles.muted}>Loading categories…</Text>
          </Panel>
        ) : categoriesQuery.isError ? (
          <View style={styles.stack}>
            <ErrorBanner
              message={
                categoriesQuery.error instanceof ApiError
                  ? categoriesQuery.error.message
                  : messageForApiError(categoriesQuery.error, 'Could not load categories.')
              }
            />
            <Button
              title="Try again"
              variant="secondary"
              onPress={() => void categoriesQuery.refetch()}
            />
          </View>
        ) : (
          <View style={styles.stack}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionLabel}>
                {kind === 'expense' ? 'EXPENSE' : 'INCOME'} · {active.length} ACTIVE
              </Text>
            </View>
            {active.length === 0 ? (
              <Panel style={styles.emptyPanel}>
                <Text style={styles.emptyTitle}>No {kind} categories yet</Text>
                <Text style={styles.muted}>
                  {canEdit
                    ? 'Add one with the + in the header. Categories keep entries organized without changing balances.'
                    : 'No categories of this kind exist in this space.'}
                </Text>
              </Panel>
            ) : (
              <Panel style={styles.listPanel}>
                {active.map((category, index) => (
                  <CategoryRow
                    key={category.id}
                    name={category.name}
                    kind={category.kind}
                    isDefault={category.is_default}
                    archived={false}
                    divider={index > 0}
                    onPress={canEdit ? () => router.push(`/category/${category.id}`) : undefined}
                  />
                ))}
              </Panel>
            )}

            {archived.length > 0 ? (
              <>
                <View style={styles.sectionHead}>
                  <Text style={styles.sectionLabel}>ARCHIVED · {archived.length}</Text>
                </View>
                <Panel style={styles.listPanel}>
                  {archived.map((category, index) => (
                    <CategoryRow
                      key={category.id}
                      name={category.name}
                      kind={category.kind}
                      isDefault={category.is_default}
                      archived
                      divider={index > 0}
                      onPress={canEdit ? () => router.push(`/category/${category.id}`) : undefined}
                    />
                  ))}
                </Panel>
              </>
            ) : null}
          </View>
        )}
      </ScrollView>
    </View>
  )
}

function CategoryRow({
  name,
  kind,
  isDefault,
  archived,
  divider,
  onPress,
}: {
  name: string
  kind: CategoryKind
  isDefault: boolean
  archived: boolean
  divider: boolean
  onPress?: () => void
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        divider && styles.rowDivider,
        archived && styles.rowArchived,
        pressed && styles.rowPressed,
      ]}
    >
      <CategoryGlyph categoryName={name} type={kind} size={30} />
      <View style={styles.rowMain}>
        <View style={styles.rowTitleLine}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {name}
          </Text>
          <View style={[styles.chip, isDefault ? styles.chipOutline : styles.chipNeutral]}>
            <Text style={[styles.chipText, !isDefault && styles.chipTextDark]}>
              {isDefault ? 'DEFAULT' : 'CUSTOM'}
            </Text>
          </View>
          {archived ? (
            <View style={[styles.chip, styles.chipNeutral]}>
              <Text style={styles.chipText}>ARCHIVED</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {archived
            ? 'Hidden from new entries · kept on history'
            : kind === 'income'
              ? 'Income category'
              : 'Expense category'}
        </Text>
      </View>
      {onPress ? <ChevronRight color={colors.inkFaint} size={15} /> : null}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  headerButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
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
  stack: {
    gap: spacing.md,
  },
  statePanel: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 24,
  },
  muted: {
    fontFamily: fonts.sans,
    fontSize: 11.5,
    lineHeight: 17,
    color: colors.inkSoft,
  },
  sectionHead: {
    marginHorizontal: 2,
    marginBottom: -4,
  },
  sectionLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 8.5,
    letterSpacing: 1.2,
    color: colors.inkSoft,
  },
  listPanel: {
    padding: 0,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 54,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(214, 214, 211, 0.75)',
  },
  rowArchived: {
    backgroundColor: colors.surfaceSoft,
  },
  rowPressed: {
    backgroundColor: colors.surfaceSoft,
  },
  rowMain: {
    flex: 1,
    minWidth: 0,
  },
  rowTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexWrap: 'wrap',
  },
  rowTitle: {
    flexShrink: 1,
    fontFamily: fonts.sansBold,
    fontSize: 12.5,
    letterSpacing: -0.15,
    color: colors.ink,
  },
  rowMeta: {
    marginTop: 2,
    fontFamily: fonts.sans,
    fontSize: 10,
    color: colors.inkSoft,
  },
  chip: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: radius.chip,
    borderWidth: 1,
  },
  chipOutline: {
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  chipNeutral: {
    borderColor: 'transparent',
    backgroundColor: colors.surfaceMuted,
  },
  chipText: {
    fontFamily: fonts.sansBold,
    fontSize: 7.5,
    letterSpacing: 0.5,
    color: colors.inkSoft,
  },
  chipTextDark: {
    color: colors.ink,
  },
  emptyPanel: {
    padding: 18,
    gap: 6,
  },
  emptyTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 17,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  helper: {
    paddingHorizontal: 2,
    fontFamily: fonts.sans,
    fontSize: 10.5,
    lineHeight: 15.5,
    color: colors.inkSoft,
  },
})
