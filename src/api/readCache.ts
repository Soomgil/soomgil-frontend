import { QueryClient } from '@tanstack/query-core'

type Group = 'trips' | 'stories' | 'social' | 'taste' | 'awards'
const client = new QueryClient({
  defaultOptions: { queries: { retry: false, networkMode: 'always', gcTime: 10 * 60_000 } },
})
let account: string | undefined

export function setReadAccount(id?: string) {
  if (id === account) return
  account = id
  client.removeQueries({ predicate: q => q.queryKey[0] !== 'awards' })
}

// Only cache JSON projections, never Axios responses, tokens or live room state.
export async function readOnce<T>(group: Group, params: unknown, seconds: number, load: () => Promise<T>): Promise<T> {
  const shared = group === 'awards'
  if (!shared && !account) return load()
  const data = await client.fetchQuery({
    queryKey: [group, shared ? null : account, params],
    queryFn: load,
    staleTime: seconds * 1000,
    gcTime: shared ? 86_400_000 : 600_000,
  })
  // Views update reactions, authors and trip summaries in place.
  return structuredClone(data)
}

export function invalidateReads(...groups: Group[]) {
  for (const group of groups) client.removeQueries({ queryKey: [group] })
}

export function afterWrite(path: string) {
  if (/^\/(stories|comments|reports|admin)/.test(path)) invalidateReads('stories')
  if (/^\/(trips|trip-invites|itineraries|votes)/.test(path)) invalidateReads('trips','social')
  if (/^\/(places|swipe|preferences)/.test(path)) invalidateReads('taste')
  if (/^\/(users|me|follows)/.test(path)) invalidateReads('social','stories','taste')
}
