import { useSyncExternalStore } from 'react'
import type { Block, Pick } from '../types'

export interface State {
  year: number | null
  programs: string[]
  divs: string[]
  picks: Pick[]
  blocks: Block[]
  taken: string[]
  /** Which year the timetable is for, e.g. 20269-20271. */
  session?: string
  /** Meeting times as last seen, to notice when UofT moves a class. */
  seen: Record<string, string>
  /** True while looking at someone else's shared link; nothing is saved until they choose to keep it. */
  viewing: boolean
}

const KEY = 'ttbplus.v1'
const EMPTY: State = { year: null, programs: [], divs: ['ARTSC'], picks: [], blocks: [], taken: [], seen: {}, viewing: false }

// Shared links hold the timetable in the URL hash, so there is no server and no account.
const encode = (s: State) =>
  encodeURIComponent(JSON.stringify([s.picks.map((p) => [p.id, p.div, Object.values(p.sel), p.lock]), s.blocks.map((b) => [b.term, b.day, b.start, b.end])]))

function decode(hash: string): State | null {
  if (!hash.startsWith('#t=')) return null
  try {
    const [picks, blocks] = JSON.parse(decodeURIComponent(hash.slice(3)))
    return {
      ...EMPTY,
      viewing: true,
      picks: picks.map(([id, div, names, lock]: [string, string, string[], string[]]) => ({
        id: String(id), div: String(div), lock: lock.map(String), sel: Object.fromEntries(names.map((n) => [String(n).slice(0, 3), String(n)])),
      })),
      blocks: blocks.map(([term, day, start, end]: number[], i: number) => ({ id: 's' + i, term: term as 0 | 1 | 2, day: +day, start: +start, end: +end })),
    }
  } catch {
    return null
  }
}

function saved(): State {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? '{}'), viewing: false }
  } catch {
    return EMPTY
  }
}

let state = decode(location.hash) ?? saved()
const subs = new Set<() => void>()

export function update(patch: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }
  if (!state.viewing) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state))
    } catch { /* storage full or blocked: the page still works, it just won't be remembered */ }
  }
  subs.forEach((f) => f())
}
export const getState = () => state
export const useStore = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), getState)

const clearHash = () => history.replaceState(null, '', location.pathname)
export function keepShared() {
  const { picks, blocks } = state
  clearHash()
  state = saved()
  update({ picks, blocks })
}
export function leaveShared() {
  clearHash()
  state = saved()
  update({})
}
export const shareUrl = () => `${location.origin}/builder#t=${encode(state)}`

window.addEventListener('hashchange', () => {
  const s = decode(location.hash)
  if (s) (state = s), subs.forEach((f) => f())
})
