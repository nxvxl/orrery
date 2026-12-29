import { useMemo } from 'react'
import { useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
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
import { ApiError } from '@orrery/api-client'
import { AppHeader } from '@/components/AppHeader'
import { FloatingAddButton } from '@/components/FloatingAddButton'
import { AccountGlyph } from '@/components/Glyphs'
import { PaperBackground } from '@/components/PaperBackground'
import { ReadOnlyBanner } from '@/components/ReadOnlyBanner'
import { Button, PageTitle, Panel, sharedStyles } from '@/components/ui'
import { api } from '@/lib/api'
import { messageForApiError } from '@/lib/errors'
import { formatMoney } from '@/lib/format'
import { useSession } from '@/session/session-context'
import { accountTypeTones, colors, fonts, radius, spacing } from '@/theme/tokens'

export default function AccountsScreen() {
  const router = useRouter()
  const { activeSpace } = useSession()
  const spaceId = activeSpace?.id
  const currency = activeSpace?.base_currency ?? 'USD'
  const canEdit = activeSpace?.role !== 'viewer'

  const accountsQuery = useQuery({
    queryKey: ['accounts', spaceId],
    enabled: Boolean(spaceId),
    queryFn: () => {
      if (!spaceId) throw new Error('No active space')
      return api.listAccounts(spaceId, true)
    },
  })

  const accounts = accountsQuery.data?.accounts ?? []
  const activeAccounts = useMemo(
    () => accounts.filter((account) => !account.archived_at),
    [accounts],
  )
  const archivedAccounts = useMemo(
    () => accounts.filter((account) => account.archived_at),
    [accounts],
  )
  const activeTotal = activeAccounts.reduce((sum, account) => sum + account.current_balance_minor, 0)
  const archivedTotal = archivedAccounts.reduce(
    (sum, account) => sum + account.current_balance_minor,
    0,
  )
  const total = accountsQuery.data?.total_balance_minor ?? 0

  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StatusBar style="light" />
      <AppHeader />
      <ScrollView
        contentContainerStyle={sharedStyles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={accountsQuery.isRefetching && !accountsQuery.isLoading}
            onRefresh={() => void accountsQuery.refetch()}
            tintColor={colors.ink}
          />
        }
      >
        <PageTitle
          title="Accounts"
          subtitle={`${activeSpace?.name ?? 'Space'} · ${activeAccounts.length} active${archivedAccounts.length ? ` · ${archivedAccounts.length} archived` : ''}`}
        />
        {!canEdit ? <ReadOnlyBanner /> : null}

        {accountsQuery.isLoading ? (
          <Panel style={styles.statePanel}>
            <ActivityIndicator color={colors.ink} />
            <Text style={sharedStyles.mutedText}>Loading accounts…</Text>
          </Panel>
        ) : accountsQuery.isError ? (
          <Panel style={styles.errorPanel}>
            <Text style={styles.errorTitle}>Couldn't load accounts</Text>
            <Text style={sharedStyles.mutedText}>
              {accountsQuery.error instanceof ApiError
                ? accountsQuery.error.message
                : messageForApiError(accountsQuery.error, 'Check your connection and try again.')}
            </Text>
            <Button
              title="Try again"
              variant="secondary"
              onPress={() => void accountsQuery.refetch()}
              style={{ marginTop: 10 }}
            />
          </Panel>
        ) : (
          <View style={styles.stack}>
            <Panel dark style={styles.totalPanel}>
              <View style={styles.totalTop}>
                <Text style={styles.darkMicro}>ACCOUNT TOTAL</Text>
                <View style={styles.darkChip}>
                  <Text style={styles.darkChipText}>
                    {(activeSpace?.name ?? 'SPACE').toUpperCase()} · {currency}
                  </Text>
                </View>
              </View>
              <Text
                style={styles.totalFigure}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.65}
              >
                {formatMoney(total, currency)}
              </Text>
              <View style={styles.totalSplit}>
                <View style={styles.totalSplitCell}>
                  <Text style={styles.splitLabel}>Active accounts</Text>
                  <Text style={styles.splitValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                    {formatMoney(activeTotal, currency)}
                  </Text>
                </View>
                <View style={[styles.totalSplitCell, styles.totalSplitCellRight]}>
                  <Text style={styles.splitLabel}>Archived</Text>
                  <Text style={styles.splitValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                    {formatMoney(archivedTotal, currency)}
                  </Text>
                </View>
              </View>
              <Text style={styles.totalFootnote}>
                Archived accounts still count toward totals and net worth.
              </Text>
            </Panel>

            {canEdit ? (
              <Button
                title="Add account"
                variant="secondary"
                onPress={() => router.push('/account/new')}
                leftIcon={<Plus color={colors.ink} size={16} strokeWidth={2.2} />}
              />
            ) : null}

            {accounts.length === 0 ? (
              <Panel style={styles.emptyPanel}>
                <Text style={styles.emptyTitle}>No accounts yet</Text>
                <Text style={sharedStyles.mutedText}>
                  {canEdit
                    ? 'Add the places where your money sits — a bank account, e-wallet, cash, or credit card — to start recording entries.'
                    : 'This space has no accounts yet.'}
                </Text>
              </Panel>
            ) : (
              <>
                <View style={styles.sectionHead}>
                  <Text style={styles.sectionLabel}>ACTIVE · {activeAccounts.length}</Text>
                </View>
                {activeAccounts.length === 0 ? (
                  <Panel style={styles.emptySmall}>
                    <Text style={sharedStyles.mutedText}>
                      No active accounts. Unarchive one or add a new account.
                    </Text>
                  </Panel>
                ) : (
                  <Panel style={styles.listPanel}>
                    {activeAccounts.map((account, index) => (
                      <AccountRow
                        key={account.id}
                        account={account}
                        currency={currency}
                        divider={index > 0}
                        onPress={canEdit ? () => router.push(`/account/${account.id}`) : undefined}
                      />
                    ))}
                  </Panel>
                )}

                {archivedAccounts.length > 0 ? (
                  <>
                    <View style={styles.sectionHead}>
                      <Text style={styles.sectionLabel}>ARCHIVED · {archivedAccounts.length}</Text>
                    </View>
                    <Panel style={styles.listPanel}>
                      {archivedAccounts.map((account, index) => (
                        <AccountRow
                          key={account.id}
                          account={account}
                          currency={currency}
                          divider={index > 0}
                          archived
                          onPress={canEdit ? () => router.push(`/account/${account.id}`) : undefined}
                        />
                      ))}
                    </Panel>
                  </>
                ) : null}
              </>
            )}
          </View>
        )}
      </ScrollView>
      {canEdit ? <FloatingAddButton /> : null}
    </View>
  )
}

function AccountRow({
  account,
  currency,
  divider,
  archived = false,
  onPress,
}: {
  account: {
    id: string
    name: string
    type: 'cash' | 'bank' | 'ewallet' | 'credit_card' | 'other'
    current_balance_minor: number
  }
  currency: string
  divider: boolean
  archived?: boolean
  onPress?: () => void
}) {
  const tone = accountTypeTones[account.type] ?? accountTypeTones.other
  const negative = account.current_balance_minor < 0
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
      <AccountGlyph type={account.type} size={30} muted={archived} />
      <View style={styles.rowMain}>
        <View style={styles.rowTitleLine}>
          <Text style={[styles.rowTitle, archived && styles.rowTitleMuted]} numberOfLines={1}>
            {account.name}
          </Text>
          {account.type === 'credit_card' ? (
            <View style={styles.cardChip}>
              <Text style={styles.cardChipText}>CARD</Text>
            </View>
          ) : null}
          {archived ? (
            <View style={styles.archivedChip}>
              <Text style={styles.archivedChipText}>ARCHIVED</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {tone.label}
          {archived ? ' · Counts in totals' : ''}
        </Text>
      </View>
      <View style={styles.rowRight}>
        <Text
          style={[
            styles.rowValue,
            negative && { color: colors.expense },
            archived && styles.rowValueMuted,
          ]}
          numberOfLines={1}
        >
          {formatMoney(account.current_balance_minor, currency)}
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
  stack: {
    gap: spacing.md,
  },
  statePanel: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 24,
  },
  errorPanel: {
    padding: 18,
    gap: 6,
  },
  errorTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 17,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  totalPanel: {
    padding: 15,
  },
  totalTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  darkMicro: {
    fontFamily: fonts.sansBold,
    fontSize: 9,
    letterSpacing: 1.4,
    color: colors.onDarkMuted,
  },
  darkChip: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: radius.chip,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  darkChipText: {
    fontFamily: fonts.sansBold,
    fontSize: 8.5,
    letterSpacing: 0.8,
    color: 'rgba(255,255,255,0.86)',
  },
  totalFigure: {
    marginTop: 8,
    fontFamily: fonts.figureSemiBold,
    fontSize: 33,
    lineHeight: 35,
    letterSpacing: -1.2,
    color: colors.signal,
  },
  totalSplit: {
    flexDirection: 'row',
    marginTop: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  totalSplitCell: {
    flex: 1,
    paddingVertical: 8,
    paddingRight: 8,
    minWidth: 0,
  },
  totalSplitCellRight: {
    paddingLeft: 10,
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(255,255,255,0.1)',
  },
  splitLabel: {
    fontFamily: fonts.sansSemiBold,
    fontSize: 9.5,
    color: 'rgba(255,255,255,0.64)',
  },
  splitValue: {
    marginTop: 3,
    fontFamily: fonts.sansBold,
    fontSize: 13.5,
    letterSpacing: -0.2,
    color: colors.accountsBright,
  },
  totalFootnote: {
    marginTop: 9,
    fontFamily: fonts.sans,
    fontSize: 9.5,
    lineHeight: 13,
    color: 'rgba(255,255,255,0.56)',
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
  emptySmall: {
    padding: 14,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 2,
    marginTop: 2,
    marginBottom: -4,
  },
  sectionLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 8.5,
    letterSpacing: 1.2,
    color: colors.inkSoft,
  },
  sectionHint: {
    fontFamily: fonts.sans,
    fontSize: 9.5,
    color: colors.inkFaint,
  },
  listPanel: {
    padding: 0,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 58,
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
  },
  rowTitle: {
    flexShrink: 1,
    fontFamily: fonts.sansBold,
    fontSize: 12.5,
    letterSpacing: -0.15,
    color: colors.ink,
  },
  rowTitleMuted: {
    color: colors.inkSoft,
  },
  rowMeta: {
    marginTop: 2,
    fontFamily: fonts.sans,
    fontSize: 10,
    color: colors.inkSoft,
  },
  rowRight: {
    flexShrink: 0,
    alignItems: 'flex-end',
  },
  rowValue: {
    fontFamily: fonts.sansBold,
    fontSize: 12.5,
    color: colors.ink,
  },
  rowValueMuted: {
    color: colors.inkSoft,
  },
  cardChip: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: radius.chip,
    backgroundColor: colors.expenseSoft,
  },
  cardChipText: {
    fontFamily: fonts.sansBold,
    fontSize: 7.5,
    letterSpacing: 0.5,
    color: colors.expense,
  },
  archivedChip: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: radius.chip,
    backgroundColor: colors.surfaceMuted,
  },
  archivedChipText: {
    fontFamily: fonts.sansBold,
    fontSize: 7.5,
    letterSpacing: 0.5,
    color: colors.inkSoft,
  },
  helperNote: {
    paddingHorizontal: 2,
    fontFamily: fonts.sans,
    fontSize: 10.5,
    lineHeight: 15.5,
    color: colors.inkSoft,
  },
})
