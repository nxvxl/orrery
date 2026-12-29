import { useLocalSearchParams } from 'expo-router'
import { AssetEditor } from '@/features/assets/AssetEditor'
import { EditorOnly } from '@/components/EditorOnly'

export default function EditAssetScreen() {
  const params = useLocalSearchParams<{ id: string }>()
  return <EditorOnly title="Edit purchase"><AssetEditor assetId={params.id} /></EditorOnly>
}
