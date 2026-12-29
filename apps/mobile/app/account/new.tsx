import { AccountEditor } from '@/features/accounts/AccountEditor'
import { EditorOnly } from '@/components/EditorOnly'

export default function NewAccountScreen() {
  return <EditorOnly title="Add account"><AccountEditor /></EditorOnly>
}
