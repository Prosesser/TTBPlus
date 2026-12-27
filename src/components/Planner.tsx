import { useMemo, useState } from 'react'
import type { Course, Program, Requirement, Tree } from '../types'
import { useApp } from '../useApp'
import { isFull } from '../lib/schedule'
import { CourseRow } from './CourseRow'
import { Icon } from './Icons'

export const codesOf = (t: Tree): string[] => (typeof t === 'string' ? [t] : ('all' in t ? t.all : t.any).flatMap(codesOf))
const level = (code: string) => { const d = code[3]; return 'ABCD'.includes(d) ? 'ABCD'.indexOf(d) + 1 : +d }
const isRule = (r: Requirement) => !r.tree && !r.pool

export function forYear(p: Program, year: number) {
  return p.reqs.filter((r) => {
    const codes = r.tree ? codesOf(r.tree) : r.pool ?? []
    const levels = codes.length ? codes.map(level) : r.browse?.lvls ?? []
    if (r.years) return r.years.includes(year) && (!levels.length || r.years.length === 1 || levels.some((l) => l <= year))
    // Programs that aren't split by year: go by course level.
    if (!levels.length) return true
    return levels.includes(year)
  })
}

export function Planner({ onBrowse }: { onBrowse: (subj: string, lvls: number[]) => void }) {
  const { state, data } = useApp()
  const programs = state.programs.map((c) => data.programs.find((p) => p.code === c)).filter((p) => p !== undefined)
  if (!state.year || !programs.length) return (
    <div className="empty"><h3>Pick your year and program</h3><p>Your required courses will show up here, straight from the Academic Calendar. You can add more than one program.</p></div>
  )
  return (
    <>
      {programs.map((p) => <ProgramReqs key={p.code} p={p} year={state.year!} onBrowse={onBrowse} />)}
      <Electives programs={programs} year={state.year} />
      <p className="fine">Requirements are read automatically from the Academic Calendar and can miss special cases. Confirm in Degree Explorer or with your department before you enrol.</p>
    </>
  )
}

function ProgramReqs({ p, year, onBrowse }: { p: Program; year: number; onBrowse: (s: string, l: number[]) => void }) {
  const reqs = forYear(p, year)
  const must = reqs.filter((r) => r.tree && !r.rec)
  const pools = reqs.filter((r) => r.pool && !r.rec)
  const rec = reqs.filter((r) => !isRule(r) && r.rec)
  const rules = reqs.filter(isRule)
  return (
    <section className="prog">
      <header><h3>{p.name}</h3><a href={p.url} target="_blank" rel="noreferrer">Official requirements</a></header>
      {p.enrol.length > 0 && <details className="enrol"><summary>How to get into this program</summary>{p.enrol.map((t, i) => <p key={i}>{t}</p>)}</details>}
      {!must.length && !pools.length && !rec.length && <p className="note">The calendar lists no specific courses for this program in year {year}. {year === 1 ? 'Use the breadth electives below to fill your timetable.' : 'Check the rules below or the official page.'}</p>}
      {must.length > 0 && <><h4>Required</h4>{must.map((r, i) => <TreeView key={i} t={r.tree!} />)}</>}
      {pools.length > 0 && <><h4>Choose from</h4>{pools.map((r, i) => <Pool key={i} r={r} year={year} onBrowse={onBrowse} />)}</>}
      {rec.length > 0 && <><h4>Recommended</h4>{rec.map((r, i) => r.tree ? <TreeView key={i} t={r.tree} /> : <Pool key={i} r={r} year={year} onBrowse={onBrowse} />)}</>}
      {rules.length > 0 && <><h4>Other rules</h4><ul className="rules">{rules.map((r, i) => <li key={i}>{r.text}<Browse r={r} onBrowse={onBrowse} /></li>)}</ul></>}
    </section>
  )
}

function Browse({ r, onBrowse }: { r: Requirement; onBrowse: (s: string, l: number[]) => void }) {
  return <>{r.browse?.subj.slice(0, 4).map((s) => <button key={s} className="chip-btn" onClick={() => onBrowse(s, r.browse!.lvls)}>Browse {s} {r.browse!.lvls.map((l) => l * 100).join('/')}</button>)}</>
}

function useDone() {
  const { state } = useApp()
  const have = new Set([...state.taken, ...state.picks.map((p) => p.id.split('-')[0])])
  const done = (t: Tree): boolean => (typeof t === 'string' ? have.has(t) : 'all' in t ? t.all.every(done) : t.any.some(done))
  return done
}

export function TreeView({ t }: { t: Tree }) {
  const done = useDone()
  if (typeof t === 'string') return <Codes codes={[t]} />
  if ('all' in t) return <>{t.all.map((x, i) => <TreeView key={i} t={x} />)}</>
  const simple = t.any.filter((x): x is string => typeof x === 'string')
  const paths = t.any.filter((x) => typeof x !== 'string')
  const ok = done(t)
  return (
    <div className={`any ${ok ? 'ok' : ''}`}>
      <p className="any-h">{ok && <Icon name="check" size={14} />}{ok ? 'Covered by your courses' : paths.length ? 'Pick one option' : 'Pick one'}</p>
      {paths.map((x, i) => <div className="path" key={i}><p className="path-h">Option {i + 1}: take all of these</p><TreeView t={x} /></div>)}
      {simple.length > 0 && (paths.length ? <div className="path"><p className="path-h">Or just one of these</p><Codes codes={simple} /></div> : <Codes codes={simple} />)}
    </div>
  )
}

function Pool({ r, year, onBrowse }: { r: Requirement; year: number; onBrowse: (s: string, l: number[]) => void }) {
  const codes = [...r.pool!].filter((c) => level(c) <= year).sort((a, b) => level(b) - level(a) || a.localeCompare(b))
  return (
    <div className="any">
      <p className="pool-h">{r.text.length > 260 ? r.text.slice(0, 240) + '…' : r.text}</p>
      {codes.length ? <Codes codes={codes} limit={6} /> : <p className="note">These are usually taken in a later year.</p>}
      <Browse r={r} onBrowse={onBrowse} />
    </div>
  )
}

/** Course rows for a list of codes, with honest notes for anything not offered or filtered out. */
function Codes({ codes, limit = 99 }: { codes: string[]; limit?: number }) {
  const { data, passes } = useApp()
  const [all, setAll] = useState(false)
  const offered = codes.flatMap((c) => data.byCode.get(c) ?? [])
  const rows = offered.filter(passes)
  const hidden = [...new Set(offered.filter((c) => !rows.includes(c)).map((c) => `${c.code} ${c.sec}`))]
  const ready = data.loaded.has('ARTSC')
  const missing = ready ? codes.filter((c) => !data.byCode.has(c)) : []
  const shown = all ? rows : rows.slice(0, limit)
  const list = (xs: string[]) => (xs.length > 8 ? `${xs.slice(0, 8).join(', ')} and ${xs.length - 8} more` : xs.join(', '))
  return (
    <>
      {!ready && <div className="skeleton" />}
      {shown.map((c) => <CourseRow key={c.id} course={c} canTake />)}
      {rows.length > shown.length && <button className="ghost" onClick={() => setAll(true)}>Show all {rows.length}</button>}
      {hidden.length > 0 && <p className="note">Hidden because {hidden.length > 1 ? 'they don’t' : 'it doesn’t'} fit: {list(hidden)}</p>}
      {missing.length > 0 && <p className="note">Not in this year’s Arts & Science timetable: {list(missing)}</p>}
    </>
  )
}

const BR = ['Creative and Cultural', 'Thought, Belief, Behaviour', 'Society and Institutions', 'Living Things', 'Physical and Mathematical']

function Electives({ programs, year }: { programs: Program[]; year: number }) {
  const { state, data, passes } = useApp()
  const have = useMemo(() => {
    const codes = new Set([...state.taken, ...state.picks.map((p) => p.id.split('-')[0])])
    return new Set([...codes].flatMap((c) => data.byCode.get(c)?.[0]?.br ?? []))
  }, [state.taken, state.picks, data.byCode])
  const firstGap = [1, 2, 3, 4, 5].find((n) => !have.has(`BR=${n}`)) ?? 1
  const [chosen, setChosen] = useState<number | null>(null)
  const [count, setCount] = useState(6)
  const br = chosen ?? firstGap
  const own = useMemo(() => new Set(programs.flatMap((p) => p.reqs.flatMap((r) => [...(r.tree ? codesOf(r.tree) : []), ...(r.pool ?? [])]))), [programs])
  const candidates = useMemo(() => {
    const seats = (c: Course) => c.S.reduce((n, s) => n + (s.k === 'LEC' ? s.m : 0), 0)
    return [...data.courses.values()]
      .filter((c) => c.div === 'ARTSC' && c.br.includes(`BR=${br}`) && c.lvl <= Math.max(1, Math.min(year, 2)) && !own.has(c.code) && !state.taken.includes(c.code)
        && data.details.has(c.id) && !data.details.get(c.id)!.pre && !data.details.get(c.id)!.co && c.S.some((s) => s.k === 'LEC' && !isFull(s)))
      .sort((a, b) => seats(b) - seats(a))
  }, [data.courses, data.details, br, own, state.taken, year])
  const rows = candidates.filter(passes)
  return (
    <section className="prog">
      <header><h3>Breadth electives</h3></header>
      <p className="note">Courses outside your program with no listed prerequisites and seats still open, biggest classes first. A check means your timetable or completed courses already touch that category.</p>
      <div className="seg wrap" role="group" aria-label="Breadth category">
        {BR.map((b, i) => <button key={b} aria-pressed={br === i + 1} onClick={() => { setChosen(i + 1); setCount(6) }}>{have.has(`BR=${i + 1}`) && <Icon name="check" size={12} />}{i + 1}. {b}</button>)}
      </div>
      {rows.slice(0, count).map((c) => <CourseRow key={c.id} course={c} canTake />)}
      {!rows.length && <p className="note">{data.details.size ? 'Nothing here right now. Try another category or turn off the fit filter.' : 'Loading electives'}</p>}
      {rows.length > count && <button className="ghost" onClick={() => setCount(count + 10)}>Show more ({rows.length - count} left)</button>}
    </section>
  )
}
