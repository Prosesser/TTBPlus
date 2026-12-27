import { describe, expect, it } from 'vitest'
import type { Course, Meeting, Section } from '../types'
import { Timetable, linked, mask, optimize, solve } from './schedule'
// @ts-expect-error plain JS module
import { requirements, tree } from '../../scripts/parse-requirements.mjs'

const sec = (n: string, t: Meeting[], extra: Partial<Section> = {}): Section => ({ n, k: n.slice(0, 3), t, i: [], e: 0, m: 10, w: 0, wl: true, d: [], ...extra })
const at = (day: number, h1: number, h2: number, term = 0, weeks = 0): Meeting => [term, day, h1 * 60, h2 * 60, 'BA', weeks]
const course = (code: string, S: Section[]): Course => ({ id: code + '-F', code, sec: 'F', name: code, campus: '', div: '', dept: '', cr: 0.5, lvl: 1, br: [], S })

describe('conflicts', () => {
  it('treats back-to-back classes as fine and overlaps as conflicts', () => {
    const a = mask(sec('LEC1', [at(1, 9, 10)]))
    expect(a & mask(sec('LEC2', [at(1, 10, 11)]))).toBe(0n)
    expect(a & mask(sec('LEC3', [[0, 1, 570, 660, '', 0]]))).not.toBe(0n)
  })
  it('separates terms and alternating weeks', () => {
    expect(mask(sec('LEC1', [at(1, 9, 10)])) & mask(sec('LEC2', [at(1, 9, 10, 1)]))).toBe(0n)
    expect(mask(sec('PRA1', [at(1, 9, 12, 0, 1)])) & mask(sec('PRA2', [at(1, 9, 12, 0, 2)]))).toBe(0n)
    expect(mask(sec('PRA1', [at(1, 9, 12, 0, 1)])) & mask(sec('LEC1', [at(1, 9, 12)]))).not.toBe(0n)
  })
})

describe('fit', () => {
  const a = course('AAA100H1', [sec('LEC0101', [at(1, 9, 10)]), sec('LEC0201', [at(1, 11, 12)])])
  const b = course('BBB100H1', [sec('LEC0101', [at(1, 9, 10)])])
  const byId = new Map([[a.id, a], [b.id, b]])
  const pick = (lock: string[]) => [{ id: a.id, div: '', sel: { LEC: 'LEC0101' }, lock }]
  it('offers a swap when an unlocked section can move', () => {
    const t = new Timetable(pick([]), [], byId)
    expect(t.fit(b)).toBe('swap')
    expect(t.withSwaps(b)).toEqual([{ LEC: 'LEC0201' }, { LEC: 'LEC0101' }])
  })
  it('respects locks and blocked time', () => {
    expect(new Timetable(pick(['LEC']), [], byId).fit(b)).toBe('conflict')
    expect(new Timetable([], [{ id: 'x', term: 2, day: 1, start: 540, end: 600 }], byId).fit(b)).toBe('conflict')
    expect(new Timetable([], [], byId).fit(b)).toBe('fits')
  })
  it('honours linked lecture and tutorial sections', () => {
    const l = sec('LEC0101', [at(1, 9, 10)], { l: ['TUT0002'] })
    expect(linked(l, sec('TUT0001', []))).toBe(false)
    const c = course('CCC100H1', [l, sec('TUT0001', [at(2, 9, 10)]), sec('TUT0002', [at(3, 9, 10)])])
    expect(solve([{ course: c }], 0n)).toEqual([{ LEC: 'LEC0101', TUT: 'TUT0002' }])
  })
  it('optimizes for later starts', () => {
    expect(optimize([{ course: a, prev: { LEC: 'LEC0101' } }], 0n, 'late')).toEqual([{ LEC: 'LEC0201' }])
  })
})

describe('requirement parsing', () => {
  it('reads nested alternatives', () => {
    expect(tree('(ECO101H1, ECO102H1)/ ECO105Y1;')).toEqual({ any: [{ all: ['ECO101H1', 'ECO102H1'] }, 'ECO105Y1'] })
    expect(tree('HIS271Y1 (or) ENG250H1 AND ENG270H1')).toEqual({ any: ['HIS271Y1', { all: ['ENG250H1', 'ENG270H1'] }] })
  })
  it('does not turn theme lists or eligible-course lists into requirements', () => {
    expect(requirements('<p>Linguistics: ITA205H1; ITA210H1; ITA360H1; ITA363H1</p>')[0].pool).toHaveLength(4)
    const many = Array.from({ length: 14 }, (_, i) => `HIS${300 + i}H1`).join(', ')
    expect(requirements(`<p>${many}</p>`)[0]).toMatchObject({ pool: expect.any(Array) })
    expect(requirements('<p>First Year:</p><p>RSM219H1, RSM220H1, RSM221H1</p>')[0].tree).toEqual({ all: ['RSM219H1', 'RSM220H1', 'RSM221H1'] })
  })
  it('keeps "credits from" lists as one choice and maps years', () => {
    const r = requirements('<p>First Year:</p><p>AAA100H1</p><p>Higher Years:</p><p>1.0 credit from:</p><ul><li>BBB200H1</li><li>BBB201H1</li></ul>')
    expect(r[0]).toMatchObject({ years: [1], tree: 'AAA100H1' })
    expect(r[1]).toMatchObject({ years: [2, 3, 4], pool: ['BBB200H1', 'BBB201H1'] })
  })
})
