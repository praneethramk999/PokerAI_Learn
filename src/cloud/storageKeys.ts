export function getUserStorageKey(baseKey: string, userId: string): string {
  return baseKey + '.user.' + userId
}
