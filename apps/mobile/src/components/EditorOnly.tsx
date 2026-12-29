import type { ReactNode } from 'react'
import { useRouter } from 'expo-router'
import { StyleSheet, Text, View } from 'react-native'
import { PaperBackground } from '@/components/PaperBackground'
import { StackHeader } from '@/components/StackHeader'
import { Button, Panel } from '@/components/ui'
import { useSession } from '@/session/session-context'
import { colors, fonts, spacing } from '@/theme/tokens'

/** Blocks create/edit screens for viewers (and for a missing active space). */
export function EditorOnly({ title, children }: { title: string; children: ReactNode }) {
  const router = useRouter()
  const { activeSpace } = useSession()

  if (activeSpace && activeSpace.role !== 'viewer') {
    return <>{children}</>
  }

  const goBack = () => {
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }

  return (
    <View style={styles.screen}>
      <PaperBackground />
      <StackHeader
        title={title}
        subtitle={
          activeSpace
            ? `${activeSpace.name} · ${activeSpace.base_currency ?? '—'}`
            : 'No active space'
        }
        onBack={goBack}
      />
      <View style={styles.center}>
        <Panel style={styles.panel}>
          <Text style={styles.heading}>
            {activeSpace ? 'Viewer access' : 'No active space'}
          </Text>
          <Text style={styles.body}>
            {activeSpace
              ? 'You can read this space, but adding or changing records requires editor or owner access. Ask the owner if you need to make changes.'
              : 'Choose or create a space before editing records.'}
          </Text>
          <Button title="Go back" variant="secondary" onPress={goBack} />
        </Panel>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  panel: {
    padding: 18,
    gap: 10,
  },
  heading: {
    fontFamily: fonts.sansBold,
    fontSize: 18,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  body: {
    fontFamily: fonts.sans,
    fontSize: 12,
    lineHeight: 18,
    color: colors.inkSoft,
  },
})
