export type CloudSyncState = 'guest' | 'syncing' | 'synced' | 'error'

export interface CloudSyncStatus {
  state: CloudSyncState
  message: string | null
}
