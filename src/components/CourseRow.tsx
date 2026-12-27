import { useEffect, useState } from 'react'
import type { Course, Section } from '../types'
import { DAY_NAMES, type Fit, clock, isFull, kindsOf, mask } from '../lib/schedule'
import { addCourse, chooseSection, removeCourse, toggleLock } from '../lib/actions'
import { update } from '../lib/store'
import { useApp } from '../useApp'
import { Icon } from './Icons'

const KIND: Record<string, string> = { LEC: 'Lectures', TUT: 'Tutorials', PRA: 'Practicals' }
const FIT: Record<Fit, string> = { added: 'Added', fits: 'Fits', swap: 'Fits with changes', conflict: 'Conflict' }
const FIT_HELP: Record<Fit, string> = {
  added: 'On your timetable', fits: 'Fits your timetable as it is', swap: 'Fits if some of your unlocked sections move', conflict: 'No combination of sections fits',
}
export const FitBadge = ({ fit }: { fit: Fit }) => <span className={`fit ${fit}`} title={FIT_HELP[fit]}>{FIT[fit]}</span>

export function times(s: Section) {
  if (!s.t.length) return s.d.some((d) => d.includes('Asynchronous')) ? ['Online, no set time'] : ['Time to be announced']
  const seen = new Set<string>()
  for (const [, d, a, b, bldg, w] of s.t) seen.add(`${DAY_NAMES[d].slice(0, 3)} ${clock(a)}-${clock(b)}${bldg ? ` ${bldg}` : ''}${w ? (w === 1 ? ' (weeks 1, 3)' : ' (weeks 2, 4)') : ''}`)
  return [...seen]
}

export function CourseRow({ course: c, startOpen = false, canTake = false }: { course: Course; startOpen?: boolean; canTake?: boolean }) {
  const { data, state, tt, allow, fitOf } = useApp()
  const [open, setOpen] = useState(startOpen)
  useEffect(() => { if (startOpen) setOpen(true) }, [startOpen])
  const fit = fitOf(c)
  const pick = state.picks.find((p) => p.id === c.id)
  const taken = state.taken.includes(c.code)
  return (
    <article className={`course ${open ? 'open' : ''} ${taken ? 'taken' : ''}`} id={`c-${c.id}`}>
      <div className="course-head">
        <button className="course-title" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Icon name="caret" /><span><b>{c.code} {c.sec}:</b> {c.name}</span>
        </button>
        {taken ? <span className="fit">Completed</span> : <FitBadge fit={fit} />}
        {pick
          ? <button className="icon-btn" aria-label={`Remove ${c.code}`} title="Remove" onClick={() => removeCourse(c.id)}><Icon name="x" /></button>
          : <button className="icon-btn add" aria-label={`Add ${c.code} ${c.sec}`} title="Add with the best-fitting sections" onClick={() => addCourse(c, data.courses, allow)}><Icon name="plus" /></button>}
      </div>
      {open && body()}
    </article>
  )

  function body() {
    const d = data.details.get(c.id)
    const info: [string, string | undefined][] = [['Prerequisites', d?.pre], ['Corequisites', d?.co], ['Exclusions', d?.ex], ['Recommended', d?.rec], ['Note', d?.note]]
    return (
      <div className="course-body">
        <p className="meta">{c.cr.toFixed(1)} credits | {c.dept}{c.br.some((b) => b.startsWith('BR=')) ? ` | ${c.br.filter((b) => b.startsWith('BR=')).join(', ')}` : ''} | seats as of {data.meta ? new Date(data.meta.synced).toLocaleString('en-CA', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'last sync'}</p>
        {d?.desc && <p className="desc">{d.desc}</p>}
        <dl>{info.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        {kindsOf(c).map((k) => {
          const others = tt.busyWithout(c.id, k)
          const locked = pick?.lock.includes(k)
          return (
            <fieldset key={k}>
              <legend>{KIND[k]}{pick && <button type="button" className="text-btn" aria-pressed={locked} onClick={() => toggleLock(c.id, k)}><Icon name={locked ? 'lock' : 'unlock'} size={13} />{locked ? 'Locked' : 'Lock'}</button>}</legend>
              {c.S.filter((s) => s.k === k).map((s) => {
                const on = pick?.sel[k] === s.n
                const clash = !!(mask(s) & others)
                return (
                  <label key={s.n} className={`sec ${on ? 'on' : ''} ${clash ? 'bad' : ''}`}>
                    <input type="radio" name={`${c.id}-${k}`} checked={on} onChange={() => chooseSection(c, k, s.n)} />
                    <span className="sec-n">{s.n}</span>
                    <span className="sec-t">{times(s).map((t) => <span key={t}>{t}</span>)}{s.i.length > 0 && <small>{s.i.join(', ')}</small>}{s.x && <small>{s.x}</small>}</span>
                    <span className="sec-s">{clash && <em>Conflict</em>}<span className={isFull(s) ? 'full' : ''}>{s.e}/{s.m}</span>{s.w > 0 && <small>{s.w} waiting</small>}</span>
                  </label>
                )
              })}
            </fieldset>
          )
        })}
        {canTake && (
          <button className="ghost" onClick={() => update((s) => ({ taken: taken ? s.taken.filter((x) => x !== c.code) : [...s.taken, c.code] }))}>
            {taken ? 'Mark as not completed' : 'I already took this'}
          </button>
        )}
      </div>
    )
  }
}
