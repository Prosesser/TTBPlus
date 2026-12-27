import { expect, it } from 'vitest'
import type { Course, Pick, Section } from '../types'
import { findChanges } from './changes'
import { toIcs } from './ics'
// @ts-expect-error plain JS module
import { estimate, parseDates } from '../../scripts/term-dates.mjs'

const sec = (n: string, h: number): Section => ({ n, k: n.slice(0, 3), t: [[0, 1, h * 60, h * 60 + 60, 'BA', 0]], i: [], e: 0, m: 9, w: 0, wl: true, d: [] })
const make = (id: string, S: Section[]): Course => ({ id, code: id.split('-')[0], sec: 'F', name: '', campus: '', div: '', dept: '', cr: 0.5, lvl: 1, br: [], S })
const pick = (id: string, LEC: string): Pick => ({ id, div: '', sel: { LEC }, lock: [] })
const map = (...cs: Course[]) => new Map(cs.map((c) => [c.id, c]))

it('spots removed courses, cancelled sections and moved classes', () => {
  const picks = [pick('AAA100H1-F', 'LEC0101'), pick('BBB100H1-F', 'LEC0101'), pick('CCC100H1-F', 'LEC0101')]
  const first = findChanges(picks, map(...picks.map((p) => make(p.id, [sec('LEC0101', 9)]))), {})
  expect([first.removed, first.missing, first.moved]).toEqual([[], [], []])
  const later = findChanges(picks, map(make('BBB100H1-F', [sec('LEC0201', 9)]), make('CCC100H1-F', [sec('LEC0101', 14)])), first.current)
  expect(later.removed.map((p) => p.id)).toEqual(['AAA100H1-F'])
  expect(later.missing.map((c) => c.id)).toEqual(['BBB100H1-F'])
  expect(later.moved.map((c) => c.id)).toEqual(['CCC100H1-F'])
})

const row = (a: string, b: string) => `<tr><td>${a}</td><td>${b}</td></tr>`
it('reads term dates and falls back to an estimate', () => {
  const html = `<h2>2026 Fall Term (F)</h2><table>${row('September 8', 'Arts &amp; Science F-term and Y-term courses begin.')}${row('October 12', 'Thanksgiving Day: University closed.')}${row('October 26 - October 30', 'Fall Study Break. No A&amp;S classes.')}${row('December 7', 'Last day of regular Arts &amp; Science classes.')}${row('December 8', 'Last day of classes for Engineering')}</table>`
  const want = { start: '2026-09-08', end: '2026-12-07', off: [['2026-10-12', '2026-10-12'], ['2026-10-26', '2026-10-30']] }
  expect(parseDates(html, '20269')).toEqual(want)
  expect(parseDates(html, '20279')).toBeNull()
  expect(estimate('20269')).toEqual({ ...want, estimated: true })
  expect(estimate('20271').off).toContainEqual(['2027-03-26', '2027-03-26'])
  // 13 Mondays from Sep 14 to Dec 7, minus Thanksgiving and reading week
  const ics = toIcs([pick('AAA100H1-F', 'LEC0101')], map(make('AAA100H1-F', [sec('LEC0101', 9)])), [want as never, want as never])
  expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(11)
})
