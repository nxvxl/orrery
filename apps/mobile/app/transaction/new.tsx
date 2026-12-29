import { TransactionEditor } from '@/features/transactions/TransactionEditor'
import { EditorOnly } from '@/components/EditorOnly'

export default function NewTransactionScreen() {
  return <EditorOnly title="Add transaction"><TransactionEditor /></EditorOnly>
}
