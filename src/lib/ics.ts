import type { Course, Pick, TermDates } from '../types'
import { sectionsOf } from './schedule'

const DAY = 864e5
const utc = (s: string) => Date.parse(s + 'T00:00:00Z')
const ymd = (t: number) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '')
const hms = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}${String(m % 60).padStart(2, '0')}00`
const esc = (s: string) => s.replace(/[\\;,]/g, '\\$&')

export function toIcs(picks: Pick[], byId: Map<string, Course>, terms: TermDates[]) {
  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TTB+//EN', 'CALSCALE:GREGORIAN']
  for (const p of picks) {
    const c = byId.get(p.id)
    if (!c) continue
    for (const s of sectionsOf(p, c)) for (const [term, day, a, b, bldg, weeks] of s.t) {
      const { start, end, off } = terms[term]
      const t0 = utc(start)
      const week1 = t0 - ((new Date(t0).getUTCDay() + 6) % 7) * DAY
      const dates: number[] = []
      for (let w = 0; w < 20; w++) {
        if (weeks && w % 2 !== weeks - 1) continue
        const d = week1 + (w * 7 + day - 1) * DAY
        if (d >= t0 && d <= utc(end) && !off.some(([x, y]) => d >= utc(x) && d <= utc(y))) dates.push(d)
      }
      dates.forEach((d) => out.push(
        'BEGIN:VEVENT', `UID:${c.id}-${s.n}-${ymd(d)}-${a}@ttbplus`, `DTSTAMP:${ymd(t0)}T000000Z`,
        `DTSTART;TZID=America/Toronto:${ymd(d)}T${hms(a)}`, `DTEND;TZID=America/Toronto:${ymd(d)}T${hms(b)}`,
        `SUMMARY:${esc(`${c.code} ${s.n}`)}`, `DESCRIPTION:${esc(c.name)}`, ...(bldg ? [`LOCATION:${esc(bldg)}`] : []), 'END:VEVENT'))
    }
  }
  return [...out, 'END:VCALENDAR'].join('\r\n')
}
