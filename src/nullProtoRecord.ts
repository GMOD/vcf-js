// Keys come from the file, so a key like `constructor` or `__proto__` must land
// as an own property rather than reach a builtin through the prototype.
// setPrototypeOf rather than Object.create(null), which returns any and stays in
// dictionary mode even when small.
export function nullProtoRecord<T>(entries?: Record<string, T>) {
  const record: Record<string, T> = { ...entries }
  Object.setPrototypeOf(record, null)
  return record
}
