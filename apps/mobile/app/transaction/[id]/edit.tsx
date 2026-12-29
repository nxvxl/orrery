import { useLocalSearchParams } from 'expo-router'
import { TransactionEditor } from '@/features/transactions/TransactionEditor'
import { EditorOnly } from '@/components/EditorOnly'

export default function EditTransactionScreen() {
  const params = useLocalSearchParams<{ id: string }>()
  return <EditorOnly title="Edit transaction"><TransactionEditor transactionId={params.id} /></EditorOnly>
}
