import type { Entry } from '../shared/api'

export function entryLink(entry: Pick<Entry, 'status' | 'id'>) {
  return '/?status=' + entry.status + '#entry-' + entry.id
}
