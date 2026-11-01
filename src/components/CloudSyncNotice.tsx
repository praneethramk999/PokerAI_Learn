import type { CloudSyncStatus } from '../cloud'

interface CloudSyncNoticeProps {
  status: CloudSyncStatus
  onRetry: () => void
}

export function CloudSyncNotice({ status, onRetry }: CloudSyncNoticeProps) {
  if (status.state === 'guest') return null

  if (status.state === 'syncing') {
    return (
      <p className="cloud-note" role="status">
        Syncing with your account...
      </p>
    )
  }

  if (status.state === 'synced') {
    return (
      <p className="cloud-note cloud-note-success" role="status">
        Saved to your account
      </p>
    )
  }

  return (
    <div className="cloud-note cloud-note-error" role="alert">
      <span>{status.message ?? 'Cloud sync failed.'}</span>
      <button type="button" className="link-btn" onClick={onRetry}>
        Retry
      </button>
    </div>
  )
}
