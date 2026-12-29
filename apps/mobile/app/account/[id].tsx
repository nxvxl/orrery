import { useLocalSearchParams } from 'expo-router'
import { AccountEditor } from '@/features/accounts/AccountEditor'
import { EditorOnly } from '@/components/EditorOnly'

export default function EditAccountScreen() {
  const params = useLocalSearchParams<{ id: string }>()
  return <EditorOnly title="Edit account"><AccountEditor accountId={params.id} /></EditorOnly>
}
