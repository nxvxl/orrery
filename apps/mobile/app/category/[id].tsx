import { useLocalSearchParams } from 'expo-router'
import { CategoryEditor } from '@/features/categories/CategoryEditor'
import { EditorOnly } from '@/components/EditorOnly'

export default function EditCategoryScreen() {
  const params = useLocalSearchParams<{ id: string }>()
  return <EditorOnly title="Edit category"><CategoryEditor categoryId={params.id} /></EditorOnly>
}
