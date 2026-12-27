import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../useApp'
import { retry } from '../lib/data'
import { findChanges } from '../lib/changes'
import { notify, rearrange, removeCourse, repick, toggleLock } from '../lib/actions'
import { DAY_NAMES, type Goal, clock } from '../lib/schedule'
import { toIcs } from '../lib/ics'
import { keepShared, leaveShared, shareUrl, update } from '../lib/store'
import { CourseRow } from './CourseRow'
import { Grid } from './Grid'
import { Link, Nav } from './Nav'
import { Planner } from './Planner'
import { ProgramPicker } from './ProgramPicker'
import { type Filters, NO_FILTERS, SearchForm, SearchResults, useSearch } from './Search'

type Tab = 'program' | 'search' | 'mine'

export function Builder() {
  const app = useApp()
  const { state, data, onlyFits, setOnlyFits, swaps, setSwaps } = app
  const [tab, setTab] = useState<Tab>(state.viewing ? 'mine' : 'program')
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  const [focus, setFocus] = useState<string | null>(null)
  const [results, setResults] = useState(true)
  // Phones show one side at a time.
  const [phone, setPhone] = useState<'courses' | 'timetable'>('courses')
  const [split, setSplit] = useState(48)
  const main = useRef<HTMLDivElement>(null)
  const found = useSearch(filters, tab === 'search')
  useEffect(() => { document.title = 'Timetable | TTB+' }, [])
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }) }, [phone])
  useEffect(() => {
    if (focus && tab === 'mine') document.getElementById(`c-${focus}`)?.scrollIntoView({ block: 'nearest' })
  }, [focus, tab])

  const openCourse = (id: string) => { setResults(true); setTab('mine'); setFocus(id); setPhone('courses') }
  const browse = (subj: string, lvls: number[]) => { setFilters({ ...NO_FILTERS, q: subj, lvl: lvls.map(String) }); setTab('search') }
  const mine = state.picks.map((p) => data.courses.get(p.id)).filter((c) => c !== undefined)
  const drag = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    const box = main.current!.getBoundingClientRect()
    const move = (ev: PointerEvent) => setSplit(Math.max(28, Math.min(68, ((ev.clientX - box.left) / box.width) * 100)))
    const el = e.currentTarget as HTMLElement
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', () => el.removeEventListener('pointermove', move), { once: true })
  }
  const heading = tab === 'program' ? 'Your program' : tab === 'search' ? `Results (${found.length.toLocaleString()} courses)` : `My courses (${mine.length})`

  return (
    <div className={`builder show-${phone}`}>
      <Nav><Link to="/">Home</Link><a href="https://ttb.utoronto.ca" target="_blank" rel="noreferrer">Official builder</a><a href="https://acorn.utoronto.ca" target="_blank" rel="noreferrer">ACORN</a>
        <button className="btn phone-only" onClick={() => { setPhone(phone === 'courses' ? 'timetable' : 'courses'); setResults(true) }}>{phone === 'courses' ? 'See timetable' : 'Back to courses'}</button></Nav>
      {state.viewing && (
        <div className="banner"><span>You’re looking at a shared timetable. Your own is untouched.</span>
          <button className="btn" onClick={keepShared}>Replace mine with this</button><button className="ghost" onClick={leaveShared}>Back to mine</button></div>
      )}
      {data.error && <div className="banner" role="alert"><span>{data.error}</span><button className="btn" onClick={() => retry(state.divs)}>Try again</button></div>}

      <h1 className="sr-only">Timetable builder</h1>
      <Changes />
      <section className="panel">
        <div className="tabs" role="tablist" aria-label="Find courses">
          {([['program', 'By program'], ['search', 'All courses'], ['mine', `My courses (${state.picks.length})`]] as [Tab, string][]).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setFocus(null); setResults(true) }}>{l}</button>
          ))}
        </div>
        {tab === 'program' && <div className="cols picker"><ProgramPicker /></div>}
        {tab === 'search' && <SearchForm f={filters} set={setFilters} />}
      </section>

      <div className={`main ${results ? '' : 'solo'}`} ref={main} style={{ '--split': `${split}%` } as React.CSSProperties}>
        {results && (
          <section className="results" aria-label="Courses">
            <header className="results-h"><h2>{heading}</h2><button className="text-btn" onClick={() => setResults(false)}>Hide results</button></header>
            {tab !== 'mine' && (
              <div className="fitbar">
                <label className="switch"><input type="checkbox" checked={onlyFits} onChange={(e) => setOnlyFits(e.target.checked)} /><i />Only show courses that fit my timetable</label>
                {onlyFits && <label className="check"><input type="checkbox" checked={swaps} onChange={(e) => setSwaps(e.target.checked)} />Include ones that fit if my unlocked sections move</label>}
              </div>
            )}
            {tab === 'program' && <Planner onBrowse={browse} />}
            {tab === 'search' && <SearchResults list={found} />}
            {tab === 'mine' && (mine.length ? mine.map((c) => <CourseRow key={c.id} course={c} startOpen={c.id === focus} canTake />)
              : <div className="empty"><h3>No courses yet</h3><p>Add some from your program or from all courses. They’ll show up here and on the timetable.</p></div>)}
          </section>
        )}
        {results && <div className="divider" onPointerDown={drag} aria-hidden="true" />}
        <TimetablePane solo={!results} showResults={() => setResults(true)} openCourse={openCourse} />
      </div>
    </div>
  )
}

/** Tells students when UofT changed something they had already picked. */
function Changes() {
  const { state, data, allow } = useApp()
  const { meta, loaded, courses } = data
  const session = meta?.terms.map((t) => t.code).join('-')
  const ready = !!session && !state.viewing && state.picks.every((p) => loaded.has(p.div))
  const newYear = ready && state.picks.length > 0 && !!state.session && state.session !== session
  const found = useMemo(() => (ready ? findChanges(state.picks, courses, state.seen) : null), [ready, state.picks, courses, state.seen])
  useEffect(() => {
    if (!ready || !found || newYear) return
    // Remember today's times for anything new, so a later change can be spotted.
    const fresh = Object.entries(found.current).filter(([k]) => !(k in state.seen))
    const stale = Object.keys(state.seen).some((k) => !(k in found.current))
    if (fresh.length || stale || state.session !== session)
      update({ session, seen: Object.fromEntries(Object.entries(found.current).map(([k, v]) => [k, state.seen[k] ?? v])) })
  }, [ready, found, newYear, session, state.seen, state.session])
  if (newYear) return (
    <div className="banner" role="alert"><span>The {meta!.terms[0].name} / {meta!.terms[1].name} timetable is out. Your saved timetable is from last year.</span>
      <button className="btn" onClick={() => { const before = { picks: state.picks, session: state.session, seen: state.seen }; update({ picks: [], session, seen: {} }); notify({ text: 'Started a new timetable', undo: before }) }}>Start fresh</button>
      <button className="ghost" onClick={() => update({ session, seen: {} })}>Keep the same courses</button></div>
  )
  if (!ready || !found) return null
  return (
    <>
      {found.removed.length > 0 && <div className="banner" role="alert"><span>UofT no longer offers {list(found.removed.map((p) => p.id.replace('-', ' ')))}.</span>
        <button className="btn" onClick={() => update({ picks: state.picks.filter((p) => !found.removed.includes(p)) })}>Remove from my timetable</button></div>}
      {found.missing.length > 0 && <div className="banner" role="alert"><span>Sections you picked in {list(found.missing.map((c) => c.code))} were cancelled.</span>
        <button className="btn" onClick={() => repick(found.missing, courses, allow)}>Pick new sections</button></div>}
      {found.moved.length > 0 && <div className="banner" role="alert"><span>UofT changed the class times for {list(found.moved.map((c) => c.code))}. Your timetable shows the new times.</span>
        <button className="btn" onClick={() => update({ seen: found.current })}>Got it</button></div>}
    </>
  )
}
const list = (xs: string[]) => new Intl.ListFormat('en-CA').format(xs)

function Menu({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null)
  return (
    <details className="pop" ref={ref} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false }} onKeyDown={(e) => { if (e.key === 'Escape') ref.current!.open = false }}>
      <summary className="btn">{label}</summary><div className="pop-body" tabIndex={-1} onClick={(e) => { if ((e.target as HTMLElement).closest('[data-close]')) ref.current!.open = false }}>{children}</div>
    </details>
  )
}

function TimetablePane({ solo, showResults, openCourse }: { solo: boolean; showResults: () => void; openCourse: (id: string) => void }) {
  const { state, data, allow } = useApp()
  const [only, setOnly] = useState<0 | 1 | null>(null)
  const names = data.meta?.terms.map((t) => t.name) ?? ['Fall', 'Winter']
  const courses = state.picks.map((p) => data.courses.get(p.id)).filter((c) => c !== undefined)
  const load = [0, 1].map((t) => courses.reduce((n, c) => n + (c.sec === 'Y' ? c.cr / 2 : (c.sec === 'F') === (t === 0) ? c.cr : 0), 0))
  const untimed = courses.flatMap((c) => c.S.filter((s) => state.picks.some((p) => p.id === c.id && p.sel[s.k] === s.n) && !s.t.length).map((s) => ({ id: c.id, text: `${c.code} ${s.n}` })))
  const copy = async () => {
    try { await navigator.clipboard.writeText(shareUrl()); notify({ text: 'Link copied. Anyone who opens it sees this timetable.' }) }
    catch { window.prompt('Copy this link', shareUrl()) }
  }
  const ics = () => {
    if (!data.meta) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([toIcs(state.picks, data.courses, data.meta.terms.map((t) => t.dates))], { type: 'text/calendar' }))
    a.download = 'uoft-timetable.ics'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    if (data.meta.terms.some((t) => t.dates.estimated)) notify({ text: 'UofT hasn’t posted all of this year’s dates yet, so the first and last weeks are estimates.' })
  }
  const goals: [Goal, string][] = [['late', 'Later starts'], ['compact', 'Fewer gaps'], ['days', 'Fewer days on campus']]
  return (
    <section className="timetable" aria-label="Timetable">
      <div className="tools">
        {solo && <button className="ghost" onClick={showResults}>Show results</button>}
        <Menu label="Share / Export">
          <button data-close onClick={copy}>Copy link</button><button data-close onClick={ics}>Download calendar (.ics)</button><button data-close onClick={() => print()}>Print</button>
        </Menu>
        <Menu label="Block off time"><BlockForm names={names} /></Menu>
        <Menu label="Rearrange">
          <p>Move unlocked sections to get:</p>
          {goals.map(([g, l]) => <button data-close key={g} disabled={!state.picks.length} onClick={() => rearrange(g, data.courses, allow)}>{l}</button>)}
        </Menu>
        <div className="terms" role="group" aria-label="Terms shown">
          {([0, 1] as const).map((t) => <button key={t} className="ghost" aria-pressed={only === t} onClick={() => setOnly(only === t ? null : t)}>{only === t ? 'Show both terms' : `Show only ${names[t].split(' ')[0]}`}</button>)}
        </div>
      </div>
      <p className="meta">{names[0]}: {load[0].toFixed(1)} credits | {names[1]}: {load[1].toFixed(1)} credits</p>
      {untimed.length > 0 && <p className="note">No set meeting time: {untimed.map((u, i) => <span key={u.text}>{i > 0 && ', '}<button className="text-btn" onClick={() => openCourse(u.id)}>{u.text}</button></span>)}</p>}
      <div className="grids">
        {([0, 1] as const).filter((t) => only === null || only === t).map((t) => (
          <Grid key={t} title={names[t]} term={t} picks={state.picks} blocks={state.blocks} byId={data.courses} onOpen={openCourse} onLock={toggleLock} onRemove={removeCourse}
            onUnblock={(id) => update((s) => ({ blocks: s.blocks.filter((b) => b.id !== id) }))} />
        ))}
      </div>
    </section>
  )
}

function BlockForm({ names }: { names: string[] }) {
  const [days, setDays] = useState<number[]>([])
  const [start, setStart] = useState(540)
  const [end, setEnd] = useState(600)
  const [term, setTerm] = useState<0 | 1 | 2>(2)
  const hours = Array.from({ length: 29 }, (_, i) => 480 + i * 30)
  const ok = days.length > 0 && end > start
  return (
    <form className="block-form" onSubmit={(e) => {
      e.preventDefault()
      if (!ok) return
      const stamp = Date.now()
      update((s) => ({ blocks: [...s.blocks, ...days.map((day) => ({ id: `${stamp}-${day}`, term, day, start, end }))] }))
      setDays([])
    }}>
      <p>Keep time free for work, a commute or sleep.</p>
      <div className="seg" role="group" aria-label="Days">{[1, 2, 3, 4, 5].map((d) => <button key={d} type="button" aria-label={DAY_NAMES[d]} aria-pressed={days.includes(d)} onClick={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])}>{DAY_NAMES[d].slice(0, 3)}</button>)}</div>
      <div className="cols two">
        <label className="field"><span className="label">From</span><select value={start} onChange={(e) => { const v = +e.target.value; setStart(v); if (end <= v) setEnd(v + 60) }}>{hours.slice(0, -2).map((h) => <option key={h} value={h}>{clock(h)}</option>)}</select></label>
        <label className="field"><span className="label">To</span><select value={end} onChange={(e) => setEnd(+e.target.value)}>{hours.filter((h) => h > start).map((h) => <option key={h} value={h}>{clock(h)}</option>)}</select></label>
      </div>
      <label className="field"><span className="label">Term</span><select value={term} onChange={(e) => setTerm(+e.target.value as 0 | 1 | 2)}><option value={2}>Both terms</option><option value={0}>{names[0]}</option><option value={1}>{names[1]}</option></select></label>
      <button className="btn" disabled={!ok}>Block this time</button>
    </form>
  )
}
