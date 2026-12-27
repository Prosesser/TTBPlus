import type { Block, Course, Meeting, Pick, Section } from '../types'

// Every meeting becomes bits in one BigInt: term x week parity x day x half-hour slot.
// Two things conflict exactly when their masks share a bit.
const SLOTS = 48
const DAYS = 7

function bits(term: number, day: number, start: number, end: number, weeks: number): bigint {
  const a = Math.floor(start / 30)
  const span = (1n << BigInt(Math.max(0, Math.ceil(end / 30) - a))) - 1n
  let out = 0n
  for (const parity of weeks === 0 ? [0, 1] : [weeks - 1])
    out |= span << BigInt(((term * 2 + parity) * DAYS + (day - 1)) * SLOTS + a)
  return out
}

const cache = new WeakMap<Section, bigint>()
export function mask(s: Section): bigint {
  let m = cache.get(s)
  if (m === undefined) {
    m = s.t.reduce((acc: bigint, [term, day, a, b, , w]: Meeting) => acc | bits(term, day, a, b, w), 0n)
    cache.set(s, m)
  }
  return m
}

export const blockMask = (b: Block) =>
  (b.term === 2 ? [0, 1] : [b.term]).reduce((acc, t) => acc | bits(t, b.day, b.start, b.end, 0), 0n)

export const kindsOf = (c: Course) => ['LEC', 'TUT', 'PRA'].filter((k) => c.S.some((s) => s.k === k))
export const isFull = (s: Section) => s.e >= s.m
export const linked = (a: Section, b: Section) =>
  [[a, b], [b, a]].every(([x, y]) => !x.l?.some((n) => n.startsWith(y.k)) || x.l.includes(y.n))

export type SectionFilter = (s: Section, c: Course) => boolean
export interface Entry { course: Course; prev?: Record<string, string>; lock?: string[] }

interface Group { ci: number; kind: string; options: Section[] }

function groupsFor(entries: Entry[], allow?: SectionFilter): Group[] | null {
  const out: Group[] = []
  for (const [ci, { course, prev, lock }] of entries.entries()) {
    for (const kind of kindsOf(course)) {
      const cur = prev?.[kind]
      const all = course.S.filter((s) => s.k === kind)
      const options = lock?.includes(kind)
        ? all.filter((s) => s.n === cur)
        : all
            .filter((s) => s.n === cur || !allow || allow(s, course))
            // Keep what the student already has, then prefer sections with space.
            .sort((a, b) => +(b.n === cur) - +(a.n === cur) || +isFull(a) - +isFull(b))
      if (!options.length) return null
      out.push({ ci, kind, options })
    }
  }
  return out.sort((a, b) => a.options.length - b.options.length)
}

function walk(groups: Group[], fixed: bigint, limit: number, visit: (chosen: Section[]) => boolean) {
  const chosen: Section[] = []
  let nodes = 0
  const step = (g: number, used: bigint): boolean => {
    if (g === groups.length) return visit(chosen)
    const { ci, options } = groups[g]
    const seen = new Set<bigint>()
    for (const s of options) {
      if (++nodes > limit) return true
      const m = mask(s)
      if (m & used) continue
      if (!s.l && seen.has(m)) continue // same times as one already tried
      if (chosen.some((o, j) => groups[j].ci === ci && !linked(o, s))) continue
      if (!s.l) seen.add(m)
      chosen.push(s)
      if (step(g + 1, used | m)) return true
      chosen.pop()
    }
    return false
  }
  step(0, fixed)
}

const toSelections = (entries: Entry[], groups: Group[], chosen: Section[]) => {
  const out: Record<string, string>[] = entries.map(() => ({}))
  chosen.forEach((s, i) => (out[groups[i].ci][groups[i].kind] = s.n))
  return out
}

/** First conflict-free set of sections, or null. */
export function solve(entries: Entry[], fixed: bigint, allow?: SectionFilter, limit = 4000) {
  const groups = groupsFor(entries, allow)
  if (!groups) return null
  let found: Record<string, string>[] | null = null
  walk(groups, fixed, limit, (chosen) => {
    found = toSelections(entries, groups, chosen)
    return true
  })
  return found as Record<string, string>[] | null
}

export type Goal = 'late' | 'compact' | 'days'

function cost(sections: Section[], goal: Goal) {
  const days = new Map<string, [number, number][]>()
  for (const s of sections) for (const [t, d, a, b] of s.t) {
    const k = `${t}-${d}`
    days.set(k, [...(days.get(k) ?? []), [a, b]])
  }
  let gaps = 0, early = 0
  for (const list of days.values()) {
    list.sort((x, y) => x[0] - y[0])
    early += Math.max(0, 660 - list[0][0])
    for (let i = 1; i < list.length; i++) gaps += Math.max(0, list[i][0] - list[i - 1][1])
  }
  if (goal === 'late') return early * 10 + gaps / 10
  if (goal === 'compact') return gaps * 10 + days.size
  return days.size * 10000 + gaps
}

/** Best arrangement found for a goal. Locked sections never move. */
export function optimize(entries: Entry[], fixed: bigint, goal: Goal, allow?: SectionFilter, limit = 150000) {
  const groups = groupsFor(entries, allow)
  if (!groups) return null
  let best: Section[] | null = null
  let bestCost = Infinity
  walk(groups, fixed, limit, (chosen) => {
    const c = cost(chosen, goal)
    if (c < bestCost) (bestCost = c), (best = [...chosen])
    return false
  })
  return best && toSelections(entries, groups, best)
}

export type Fit = 'added' | 'fits' | 'swap' | 'conflict'

export function sectionsOf(pick: Pick, course: Course): Section[] {
  return course.S.filter((s) => pick.sel[s.k] === s.n)
}

export class Timetable {
  entries: Entry[]
  blocked: bigint
  busy: bigint
  ids: Set<string>
  constructor(picks: Pick[], blocks: Block[], byId: Map<string, Course>) {
    this.entries = picks.flatMap((p) => {
      const course = byId.get(p.id)
      return course ? [{ course, prev: p.sel, lock: p.lock }] : []
    })
    this.ids = new Set(picks.map((p) => p.id))
    this.blocked = blocks.reduce((a, b) => a | blockMask(b), 0n)
    this.busy = this.entries.reduce((a, e) => a | this.maskOf(e), this.blocked)
  }
  private maskOf(e: Entry) {
    return e.course.S.reduce((a, s) => (e.prev?.[s.k] === s.n ? a | mask(s) : a), 0n)
  }
  /** Everything on the timetable except one course (or one kind of section in it). */
  busyWithout(id: string, kind?: string) {
    return this.entries.reduce(
      (a, e) => e.course.S.reduce((x, s) => (e.prev?.[s.k] === s.n && !(e.course.id === id && (!kind || kind === s.k)) ? x | mask(s) : x), a),
      this.blocked,
    )
  }
  fit(course: Course, allow?: SectionFilter, swaps = true): Fit {
    if (this.ids.has(course.id)) return 'added'
    if (solve([{ course }], this.busy, allow)) return 'fits'
    if (!swaps || !this.entries.length || !solve([{ course }], this.blocked, allow)) return 'conflict'
    return this.withSwaps(course, allow, 1500) ? 'swap' : 'conflict'
  }
  withSwaps(course: Course, allow?: SectionFilter, limit = 8000) {
    return solve([...this.entries, { course }], this.blocked, allow, limit)
  }
}

export const DAY_NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export function clock(min: number) {
  const h = Math.floor(min / 60)
  return `${h % 12 || 12}${min % 60 ? ':' + String(min % 60).padStart(2, '0') : ''}${h < 12 || h === 24 ? 'am' : 'pm'}`
}
