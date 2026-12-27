import { useSyncExternalStore } from 'react'
import type { Course } from '../types'
import { type Goal, type SectionFilter, Timetable, kindsOf, optimize, isFull } from './schedule'
import { type State, getState, update } from './store'

export interface Toast { text: string; undo?: Partial<State> }
let toast: Toast | null = null
let timer = 0
const subs = new Set<() => void>()
export function notify(t: Toast | null) {
  toast = t
  clearTimeout(timer)
  if (t) timer = window.setTimeout(() => notify(null), 7000)
  subs.forEach((f) => f())
}
export const useToast = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => toast)
export function undo() {
  if (toast?.undo) update(toast.undo)
  notify(null)
}
const snapshot = () => ({ picks: getState().picks, blocks: getState().blocks })

/** Nobody takes the Fall and Winter offering of one course, so adding one replaces the other. */
function withoutOtherTerm(course: Course) {
  const s = getState()
  return { ...s, picks: s.picks.filter((p) => p.id === course.id || p.id.split('-')[0] !== course.code) }
}

export function addCourse(course: Course, byId: Map<string, Course>, allow?: SectionFilter) {
  const before = snapshot()
  if (before.picks.some((p) => p.id === course.id)) return
  const s = withoutOtherTerm(course)
  const tt = new Timetable(s.picks, s.blocks, byId)
  const base = { id: course.id, div: course.div, lock: [] as string[] }

  // solve against what's there; if that fails, let unlocked sections move.
  const alone = new Timetable([], [], byId)
  alone.blocked = tt.busy
  const direct = alone.withSwaps(course, allow)
  if (direct) {
    update({ picks: [...s.picks, { ...base, sel: direct[0] }] })
    return notify({ text: `Added ${course.code}`, undo: before })
  }
  const moved = tt.withSwaps(course, allow)
  if (moved) {
    const names: string[] = []
    const solved = new Map(tt.entries.map((e, i) => [e.course.id, moved[i]]))
    const picks = s.picks.map((p) => {
      const sel = solved.get(p.id)
      if (!sel) return p
      if (Object.keys(sel).some((k) => sel[k] !== p.sel[k])) names.push(p.id.split('-')[0])
      return { ...p, sel }
    })
    update({ picks: [...picks, { ...base, sel: moved[moved.length - 1] }] })
    return notify({ text: `Added ${course.code}. Changed sections for ${names.join(', ')} to make room.`, undo: before })
  }
  const sel = Object.fromEntries(kindsOf(course).map((k) => {
    const list = course.S.filter((x) => x.k === k)
    return [k, (list.find((x) => !isFull(x)) ?? list[0]).n]
  }))
  update({ picks: [...s.picks, { ...base, sel }] })
  notify({ text: `Added ${course.code}, but it overlaps something on your timetable.`, undo: before })
}

export function removeCourse(id: string) {
  const before = snapshot()
  update((s) => ({ picks: s.picks.filter((p) => p.id !== id) }))
  notify({ text: `Removed ${id.split('-')[0]}`, undo: before })
}

export function chooseSection(course: Course, kind: string, name: string) {
  const before = snapshot()
  const s = withoutOtherTerm(course)
  if (!s.picks.some((p) => p.id === course.id)) {
    const chosen = course.S.find((x) => x.n === name)!
    const sel = Object.fromEntries(kindsOf(course).map((k) => {
      const list = course.S.filter((x) => x.k === k)
      return [k, (list.find((x) => chosen.l?.includes(x.n)) ?? list.find((x) => !isFull(x)) ?? list[0]).n]
    }))
    update({ picks: [...s.picks, { id: course.id, div: course.div, lock: [], sel: { ...sel, [kind]: name } }] })
    return notify({ text: `Added ${course.code} ${name}`, undo: before })
  }
  update({
    picks: s.picks.map((p) => {
      if (p.id !== course.id) return p
      const sel = { ...p.sel, [kind]: name }
      // Some lectures only go with certain tutorials; follow the link.
      const l = course.S.find((x) => x.n === name)?.l
      if (l) for (const k of kindsOf(course)) if (k !== kind && l.some((n) => n.startsWith(k)) && !l.includes(sel[k])) sel[k] = l.find((n) => n.startsWith(k))!
      return { ...p, sel }
    }),
  })
}

export function toggleLock(id: string, kind: string) {
  update((s) => ({
    picks: s.picks.map((p) => (p.id === id ? { ...p, lock: p.lock.includes(kind) ? p.lock.filter((k) => k !== kind) : [...p.lock, kind] } : p)),
  }))
}

export function rearrange(goal: Goal, byId: Map<string, Course>, allow?: SectionFilter) {
  const s = getState()
  const tt = new Timetable(s.picks, s.blocks, byId)
  const best = optimize(tt.entries, tt.blocked, goal, allow)
  if (!best) return notify({ text: 'No conflict-free arrangement exists for these courses. Try unlocking a section or removing a blocked time.' })
  const before = snapshot()
  const solved = new Map(tt.entries.map((e, i) => [e.course.id, best[i]]))
  let changed = 0
  const picks = s.picks.map((p) => {
    const sel = solved.get(p.id) ?? p.sel
    if (Object.keys(sel).some((k) => sel[k] !== p.sel[k])) changed++
    return { ...p, sel }
  })
  if (!changed) return notify({ text: 'Your timetable is already the best arrangement found for that.' })
  update({ picks })
  notify({ text: `Changed sections in ${changed} course${changed > 1 ? 's' : ''}. Locked sections stayed put.`, undo: before })
}

/** Choose replacements for cancelled sections, moving other unlocked sections only if needed. */
export function repick(broken: Course[], byId: Map<string, Course>, allow?: SectionFilter) {
  const before = snapshot()
  const ids = new Set(broken.map((c) => c.id))
  update((s) => ({ picks: s.picks.filter((p) => !ids.has(p.id)) }))
  for (const c of broken) addCourse(c, byId, allow)
  notify({ text: `Picked new sections for ${broken.map((c) => c.code).join(', ')}`, undo: before })
}
