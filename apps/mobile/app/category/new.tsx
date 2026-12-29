import { CategoryEditor } from '@/features/categories/CategoryEditor'
import { EditorOnly } from '@/components/EditorOnly'

export default function NewCategoryScreen() {
  return <EditorOnly title="New category"><CategoryEditor /></EditorOnly>
}
