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
import { ChevronRight, Gem, Plus } from 'lucide-react-native'
import { ApiError } from '@orrery/api-client'
import { AppHeader } from '@/components/AppHeader'
import { AssetGlyph } from '@/components/Glyphs'
import { FloatingAddButton } from '@/components/FloatingAddButton'
import { PaperBackground } from '@/components/PaperBackground'
import { ReadOnlyBanner } from '@/components/ReadOnlyBanner'
import { Button, PageTitle, Panel, sharedStyles } from '@/components/ui'
import { api } from '@/lib/api'
import { messageForApiError } from '@/lib/errors'
import { formatDate, formatMoney, formatPercent } from '@/lib/format'
import { useSession } from '@/session/session-context'
import { assetClassTones, colors, fonts, radius, spacing } from '@/theme/tokens'

export default function AssetsScreen() {
  const router = useRouter()
  const { activeSpace } = useSession()
  const spaceId = activeSpace?.id
  const currency = activeSpace?.base_currency ?? 'USD'
  const canEdit = activeSpace?.role !== 'viewer'

  const assetsQuery = useQuery({
    queryKey: ['assets', spaceId],
    enabled: Boolean(spaceId),
    queryFn: () => {
      if (!spaceId) throw new Error('No active space')
      return api.listAssets(spaceId)
    },
  })

  const accountsQuery = useQuery({
    queryKey: ['accounts', spaceId],
    enabled: Boolean(spaceId),
    queryFn: () => {
      if (!spaceId) throw new Error('No active space')
      return api.listAccounts(spaceId, true)
    },
  })

  const accounts = accountsQuery.data?.accounts ?? []
  const accountById = useMemo(
    () => new Map(accounts.map((account) => [account.id, account])),
    [accounts],
  )
  const assets = assetsQuery.data?.assets ?? []
  const total = assetsQuery.data?.total_value_minor ?? 0
  const allocation = assetsQuery.data?.allocation ?? []
  const visibleAllocation = allocation.filter((item) => item.value_minor > 0)

  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StatusBar style="light" />
      <AppHeader />
      <ScrollView
        contentContainerStyle={sharedStyles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={assetsQuery.isRefetching && !assetsQuery.isLoading}
            onRefresh={() => {
              void assetsQuery.refetch()
              void accountsQuery.refetch()
            }}
            tintColor={colors.ink}
          />
        }
      >
        <PageTitle
          title="Assets"
          subtitle={`${activeSpace?.name ?? 'Space'} · valued at purchase price`}
        />
        {!canEdit ? <ReadOnlyBanner /> : null}

        {assetsQuery.isLoading ? (
          <Panel style={styles.statePanel}>
            <ActivityIndicator color={colors.ink} />
            <Text style={sharedStyles.mutedText}>Loading assets…</Text>
          </Panel>
        ) : assetsQuery.isError ? (
          <Panel style={styles.errorPanel}>
            <Text style={styles.errorTitle}>Couldn't load assets</Text>
            <Text style={sharedStyles.mutedText}>
              {assetsQuery.error instanceof ApiError
                ? assetsQuery.error.message
                : messageForApiError(assetsQuery.error, 'Check your connection and try again.')}
            </Text>
            <Button
              title="Try again"
              variant="secondary"
              onPress={() => void assetsQuery.refetch()}
              style={{ marginTop: 10 }}
            />
          </Panel>
        ) : assets.length === 0 ? (
          <Panel style={styles.emptyPanel}>
            <View style={styles.emptyGlyph}>
              <Gem color={colors.carbon700} size={22} strokeWidth={1.9} />
            </View>
            <Text style={styles.emptyTitle}>No purchases recorded</Text>
            <Text style={sharedStyles.mutedText}>
              Log what you paid for gold, funds, property, or anything else you own. Assets are
              tracked at purchase price, not live market value.
            </Text>
            {canEdit ? (
              <Button
                title="Record a purchase"
                variant="secondary"
                onPress={() => router.push('/asset/new')}
                leftIcon={<Plus color={colors.ink} size={16} strokeWidth={2.2} />}
                style={{ marginTop: 4 }}
              />
            ) : null}
          </Panel>
        ) : (
          <View style={styles.stack}>
            <Panel style={styles.totalPanel}>
              <View style={styles.totalHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.micro}>TOTAL ASSETS · PURCHASE PRICE</Text>
                  <Text
                    style={styles.totalFigure}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.65}
                  >
                    {formatMoney(total, currency)}
                  </Text>
                  <Text style={styles.totalSub}>
                    {assets.length} purchase {assets.length === 1 ? 'lot' : 'lots'} · Not a market
                    valuation
                  </Text>
                </View>
              </View>

              {visibleAllocation.length > 0 ? (
                <View style={styles.allocation}>
                  <View style={styles.allocBar}>
                    {visibleAllocation.map((item) => (
                      <View
                        key={item.class}
                        style={{
                          width: `${(item.value_minor / total) * 100}%`,
                          backgroundColor:
                            assetClassTones[item.class]?.fill ?? colors.inkFaint,
                        }}
                      />
                    ))}
                  </View>
                  <View style={styles.allocLegend}>
                    {visibleAllocation.map((item) => (
                      <View key={item.class} style={styles.allocLegendItem}>
                        <View
                          style={[
                            styles.sq,
                            {
                              backgroundColor:
                                assetClassTones[item.class]?.fill ?? colors.inkFaint,
                            },
                          ]}
                        />
                        <Text style={styles.allocName} numberOfLines={1}>
                          {assetClassTones[item.class]?.label ?? item.class}
                        </Text>
                        <Text style={styles.allocPct}>
                          {formatPercent((item.value_minor / total) * 100)}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}
            </Panel>

            {canEdit ? (
              <Button
                title="Record a purchase"
                variant="secondary"
                onPress={() => router.push('/asset/new')}
                leftIcon={<Plus color={colors.ink} size={16} strokeWidth={2.2} />}
              />
            ) : null}

            <View style={styles.sectionHead}>
              <Text style={styles.sectionLabel}>PURCHASE LOTS · {assets.length}</Text>
            </View>
            <Panel style={styles.listPanel}>
              {assets.map((asset, index) => {
                const source = asset.source_account_id
                  ? accountById.get(asset.source_account_id)
                  : undefined
                const classLabel = assetClassTones[asset.class]?.label ?? asset.class
                const quantityPart =
                  asset.quantity && asset.unit ? ` · ${asset.quantity} ${asset.unit}` : ''
                const sourcePart = source
                  ? ` · Paid from ${source.name}`
                  : ' · No funding account'
                return (
                  <Pressable
                    key={asset.id}
                    accessibilityRole={canEdit ? 'button' : undefined}
                    disabled={!canEdit}
                    onPress={canEdit ? () => router.push(`/asset/${asset.id}`) : undefined}
                    style={({ pressed }) => [
                      styles.row,
                      index > 0 && styles.rowDivider,
                      pressed && styles.rowPressed,
                    ]}
                  >
                    <AssetGlyph assetClass={asset.class} size={30} />
                    <View style={styles.rowMain}>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {asset.name}
                      </Text>
                      <Text style={styles.rowMeta} numberOfLines={1}>
                        {classLabel}
                        {quantityPart}
                        {sourcePart}
                      </Text>
                    </View>
                    <View style={styles.rowRight}>
                      <Text style={styles.rowValue}>
                        {formatMoney(asset.purchase_price_minor, currency)}
                      </Text>
                      <Text style={styles.rowDate}>{formatDate(asset.purchase_date, 'short')}</Text>
                    </View>
                    {canEdit ? <ChevronRight color={colors.inkFaint} size={15} /> : null}
                  </Pressable>
                )
              })}
            </Panel>
          </View>
        )}
      </ScrollView>
      {canEdit ? <FloatingAddButton /> : null}
    </View>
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
  emptyPanel: {
    alignItems: 'flex-start',
    padding: 18,
    gap: 8,
  },
  emptyGlyph: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: 'rgba(16, 16, 16, 0.1)',
    backgroundColor: colors.surfaceSoft,
  },
  emptyTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 17,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  totalPanel: {
    padding: 14,
  },
  totalHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  micro: {
    fontFamily: fonts.sansBold,
    fontSize: 8.5,
    letterSpacing: 1.1,
    color: colors.inkFaint,
  },
  totalFigure: {
    marginTop: 7,
    fontFamily: fonts.figureSemiBold,
    fontSize: 32,
    lineHeight: 34,
    letterSpacing: -1.1,
    color: colors.ink,
  },
  totalSub: {
    marginTop: 6,
    fontFamily: fonts.sans,
    fontSize: 10,
    lineHeight: 14,
    color: colors.inkSoft,
  },
  allocation: {
    marginTop: 12,
    gap: 9,
  },
  allocBar: {
    flexDirection: 'row',
    height: 10,
    gap: 1,
    borderRadius: radius.bar,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
  },
  allocLegend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  allocLegendItem: {
    width: '47%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sq: {
    width: 7,
    height: 7,
    borderRadius: 1,
  },
  allocName: {
    flex: 1,
    fontFamily: fonts.sansSemiBold,
    fontSize: 10,
    color: colors.ink,
  },
  allocPct: {
    fontFamily: fonts.sans,
    fontSize: 10,
    color: colors.inkSoft,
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
  rowPressed: {
    backgroundColor: colors.surfaceSoft,
  },
  rowMain: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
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
  rowRight: {
    flexShrink: 0,
    alignItems: 'flex-end',
  },
  rowValue: {
    fontFamily: fonts.sansBold,
    fontSize: 12.5,
    color: colors.ink,
  },
  rowDate: {
    marginTop: 2,
    fontFamily: fonts.sans,
    fontSize: 9.5,
    color: colors.inkFaint,
  },
  helper: {
    paddingHorizontal: 2,
    fontFamily: fonts.sans,
    fontSize: 10.5,
    lineHeight: 15.5,
    color: colors.inkSoft,
  },
})
