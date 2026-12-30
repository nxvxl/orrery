/**
 * Marks retries of one create as the same request. Generate it once per form,
 * not per submit. Avoids `crypto.randomUUID`, which browsers only expose over
 * HTTPS or on localhost. It only has to be unique within a space.
 */
export function newIdempotencyKey(): string {
  const random = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0')
  return `txn-${Date.now().toString(36)}-${random()}${random()}`
}
