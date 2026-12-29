import { AssetEditor } from '@/features/assets/AssetEditor'
import { EditorOnly } from '@/components/EditorOnly'

export default function NewAssetScreen() {
  return <EditorOnly title="Record a purchase"><AssetEditor /></EditorOnly>
}
