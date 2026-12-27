import type { Course, Pick } from '../types'
import { kindsOf, sectionsOf } from './schedule'

/** Compare a saved timetable with today's course data. */
export function findChanges(picks: Pick[], byId: Map<string, Course>, seen: Record<string, string>) {
  const removed: Pick[] = []
  const missing: Course[] = []
  const moved: Course[] = []
  const current: Record<string, string> = {}
  for (const p of picks) {
    const c = byId.get(p.id)
    if (!c) { removed.push(p); continue }
    const chosen = sectionsOf(p, c)
    if (chosen.length < kindsOf(c).length) { missing.push(c); continue }
    let changed = false
    for (const s of chosen) {
      const key = `${c.id} ${s.n}`
      current[key] = s.t.map(([term, day, a, b, , w]) => [term, day, a, b, w].join('.')).sort().join(' ')
      if (key in seen && seen[key] !== current[key]) changed = true
    }
    if (changed) moved.push(c)
  }
  return { removed, missing, moved, current }
}
