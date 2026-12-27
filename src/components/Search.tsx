import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import type { Course } from '../types'
import { type Space, useApp } from '../useApp'
import { DAY_NAMES } from '../lib/schedule'
import { update } from '../lib/store'
import { Combo } from './Combo'
import { CourseRow } from './CourseRow'

export interface Filters { q: string; dept: string[]; sess: string[]; br: string[]; inst: string; lvl: string[]; mode: string[]; day: string[]; time: string[]; campus: string[]; cr: string[] }
export const NO_FILTERS: Filters = { q: '', dept: [], sess: ['F', 'S', 'Y'], br: [], inst: '', lvl: [], mode: [], day: [], time: [], campus: [], cr: [] }

const opts = (xs: string[]) => xs.map((x) => ({ value: x, label: x }))
const TIMES = [{ value: 'am', label: 'Morning (8am - 11:59am)' }, { value: 'pm', label: 'Afternoon (12pm - 4:59pm)' }, { value: 'eve', label: 'Evening (5pm - 9pm)' }]
const part = (m: number) => (m < 720 ? 'am' : m < 1020 ? 'pm' : 'eve')
const CAMPUS: Record<string, string> = { 'University of Toronto at Mississauga': 'Mississauga' }

export function matches(c: Course, f: Filters) {
  if (!f.sess.includes(c.sec)) return false
  const q = f.q.trim().toLowerCase()
  if (q) {
    const code = c.code.toLowerCase()
    if (/^[a-z]{3}$/.test(q) ? !(code.startsWith(q) || c.name.toLowerCase().split(/\W+/).includes(q)) : !q.split(/\s+/).every((w) => code.includes(w) || c.name.toLowerCase().includes(w))) return false
  }
  if (f.dept.length && !f.dept.includes(c.dept)) return false
  if (f.br.length && !f.br.some((b) => { const [div, code] = b.split('$'); return c.div === div && c.br.includes(code) })) return false
  if (f.lvl.length && !f.lvl.includes(String(c.lvl))) return false
  if (f.campus.length && !f.campus.includes(c.campus)) return false
  if (f.cr.length && !f.cr.includes(c.cr.toFixed(2))) return false
  const inst = f.inst.trim().toLowerCase()
  if (!inst && !f.mode.length && !f.day.length && !f.time.length) return true
  // Day, time, mode and instructor must all hold for the same primary section.
  const primary = c.S.some((s) => s.k === 'LEC') ? 'LEC' : c.S[0].k
  return c.S.some((s) => s.k === primary
    && (!inst || s.i.some((n) => n.toLowerCase().includes(inst)))
    && (!f.mode.length || s.d.some((d) => f.mode.includes(d)))
    && (!f.day.length || (s.t.length > 0 && s.t.every((t) => f.day.includes(DAY_NAMES[t[1]]))))
    && (!f.time.length || (s.t.length > 0 && s.t.every((t) => f.time.includes(part(t[2]))))))
}

export function SearchForm({ f, set }: { f: Filters; set: (f: Filters) => void }) {
  const { data, state, space, setSpace } = useApp()
  const [more, setMore] = useState(false)
  const courses = useMemo(() => [...data.courses.values()].filter((c) => state.divs.includes(c.div)), [data.courses, state.divs])
  const uniq = (g: (c: Course) => string) => [...new Set(courses.map(g))].filter(Boolean).sort()
  const depts = useMemo(() => opts(uniq((c) => c.dept)), [courses])
  const modes = useMemo(() => opts([...new Set(courses.flatMap((c) => c.S.flatMap((s) => s.d)))].sort()), [courses])
  const credits = useMemo(() => opts(uniq((c) => c.cr.toFixed(2))), [courses])
  const campuses = useMemo(() => uniq((c) => c.campus).map((x) => ({ value: x, label: CAMPUS[x] ?? x })), [courses])
  const [fall, winter] = data.meta?.terms.map((t) => t.name) ?? ['Fall', 'Winter']
  const breadths = (data.meta?.breadths ?? []).filter((b) => state.divs.includes(b.div)).map((b) => ({ value: `${b.div}$${b.value}`, label: b.label }))
  const extra = [f.br, f.lvl, f.mode, f.day, f.time, f.campus, f.cr].filter((x) => x.length).length + (f.inst ? 1 : 0) + (space !== 'all' ? 1 : 0)
  return (
    <>
      <h2>Step 1: Faculty and session</h2>
      <div className="cols two">
        <Combo label="Faculty / Division" options={data.meta?.divisions ?? []} value={state.divs} onChange={(divs) => update({ divs })} />
        <Combo label="Session" options={[{ value: 'F', label: `${fall} (F)` }, { value: 'S', label: `${winter} (S)` }, { value: 'Y', label: 'Fall-Winter (Y)' }]} value={f.sess} onChange={(sess) => set({ ...f, sess })} />
      </div>
      <h2>Step 2: Find courses</h2>
      <div className="cols two">
        <Text label="Course code, title or keyword" value={f.q} onChange={(q) => set({ ...f, q })} placeholder="MAT223 or linear algebra" />
        <Combo label="Department / Subject area" options={depts} value={f.dept} onChange={(dept) => set({ ...f, dept })} placeholder="Type something" max={200} />
      </div>
      <div className="row">
        <button className="text-btn" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Show fewer filters' : `Show more filters${extra ? ` (${extra} on)` : ''}`}</button>
        <button className="text-btn" onClick={() => { set(NO_FILTERS); setSpace('all') }}>Reset filters</button>
      </div>
      {more && (
        <>
          <div className="cols four">
            <Combo label="Breadth / Elective category" options={breadths} value={f.br} onChange={(br) => set({ ...f, br })} />
            <Text label="Instructor" value={f.inst} onChange={(inst) => set({ ...f, inst })} placeholder="Type a name" />
            <Combo label="Course level" options={[1, 2, 3, 4, 5].map((l) => ({ value: String(l), label: l === 5 ? '500+' : `${l}00/${' ABCD'[l]}` }))} value={f.lvl} onChange={(lvl) => set({ ...f, lvl })} />
            <Combo label="Delivery mode" options={modes} value={f.mode} onChange={(mode) => set({ ...f, mode })} />
            <Combo label="Day preference" options={opts(DAY_NAMES.slice(1, 7))} value={f.day} onChange={(day) => set({ ...f, day })} />
            <Combo label="Time preference" options={TIMES} value={f.time} onChange={(time) => set({ ...f, time })} />
            <Combo label="Campus" options={campuses} value={f.campus} onChange={(campus) => set({ ...f, campus })} />
            <Combo label="Credit weight" options={credits} value={f.cr} onChange={(cr) => set({ ...f, cr })} />
          </div>
          <fieldset className="space">
            <legend>Waitlist and availability</legend>
            {([['all', 'See all courses'], ['open', 'Only courses with space'], ['waitlist', 'Courses with space or a waitlist']] as [Space, string][]).map(([v, l]) => (
              <label key={v}><input type="radio" name="space" checked={space === v} onChange={() => setSpace(v)} />{l}</label>
            ))}
          </fieldset>
        </>
      )}
    </>
  )
}

function Text({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  return <label className="field"><span className="label">{label}</span><input className="text" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} /></label>
}

const PER = 20
export function useSearch(f: Filters, active: boolean) {
  const { data, state, allow, passes } = useApp()
  const late = useDeferredValue(f)
  return useMemo(() => {
    if (!active) return []
    const q = late.q.trim().toLowerCase()
    const out = [...data.courses.values()].filter((c) => state.divs.includes(c.div) && matches(c, late)
      && (!allow || !c.S.some((s) => s.k === 'LEC') || c.S.some((s) => s.k === 'LEC' && allow(s, c))) && passes(c))
    return out.sort((a, b) => (q ? +b.code.toLowerCase().startsWith(q) - +a.code.toLowerCase().startsWith(q) : 0) || a.id.localeCompare(b.id))
  }, [active, data.courses, late, state.divs, allow, passes])
}

export function SearchResults({ list }: { list: Course[] }) {
  const { data, state } = useApp()
  const [page, setPage] = useState(1)
  const pages = Math.max(1, Math.ceil(list.length / PER))
  useEffect(() => setPage(1), [list.length])
  if (!state.divs.length) return <div className="empty"><h3>Pick a faculty</h3><p>Choose at least one faculty above to see its courses.</p></div>
  if (!state.divs.every((d) => data.loaded.has(d))) return <>{Array.from({ length: 8 }, (_, i) => <div className="skeleton" key={i} />)}</>
  if (!list.length) return <div className="empty"><h3>No courses match</h3><p>Remove a filter, or turn off “Only show courses that fit”.</p></div>
  const at = Math.min(page, pages)
  const pager = pages > 1 && (
    <div className="pager" role="navigation" aria-label="Pages">
      <button disabled={at === 1} onClick={() => setPage(1)} aria-label="First page">««</button>
      <button disabled={at === 1} onClick={() => setPage(at - 1)}>Previous</button>
      <span aria-current="page">{at} of {pages}</span>
      <button disabled={at === pages} onClick={() => setPage(at + 1)}>Next</button>
      <button disabled={at === pages} onClick={() => setPage(pages)} aria-label="Last page">»»</button>
    </div>
  )
  return <>{pager}{list.slice((at - 1) * PER, at * PER).map((c) => <CourseRow key={c.id} course={c} />)}{pager}</>
}
