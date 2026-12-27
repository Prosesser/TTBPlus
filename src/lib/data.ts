import { useEffect, useSyncExternalStore } from 'react'
import type { Course, Details, Meta, Program } from '../types'

interface Data {
  meta: Meta | null
  programs: Program[]
  courses: Map<string, Course>
  byCode: Map<string, Course[]>
  details: Map<string, Details>
  loaded: Set<string>
  error: string | null
}

let data: Data = { meta: null, programs: [], courses: new Map(), byCode: new Map(), details: new Map(), loaded: new Set(), error: null }
const subs = new Set<() => void>()
const set = (p: Partial<Data>) => ((data = { ...data, ...p }), subs.forEach((f) => f()))

const pending = new Map<string, Promise<unknown>>()
function once<T>(name: string, then: (x: T) => void) {
  if (pending.has(name)) return
  pending.set(name, fetch(`/data/${name}.json`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then(then)
    .catch(() => {
      pending.delete(name)
      set({ error: 'Course data didn’t load. Check your connection and try again.' })
    }))
}

export function load(divs: string[]) {
  once<Meta>('meta', (meta) => set({ meta }))
  once<Program[]>('programs', (programs) => set({ programs }))
  for (const div of divs) once<Course[]>(`courses-${div}`, (list) => {
    const courses = new Map(data.courses)
    const byCode = new Map(data.byCode)
    for (const c of list) {
      c.div = div
      courses.set(c.id, c)
      byCode.set(c.code, [...(byCode.get(c.code) ?? []), c])
    }
    set({ courses, byCode, loaded: new Set(data.loaded).add(div) })
    once<Record<string, Details>>(`details-${div}`, (d) => set({ details: new Map([...data.details, ...Object.entries(d)]) }))
  })
}
export const retry = (divs: string[]) => (set({ error: null }), load(divs))

export function useData(divs: string[]) {
  const key = [...new Set(divs)].sort().join()
  useEffect(() => load(key.split(',').filter(Boolean)), [key])
  return useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => data)
}
