/** [term 0|1, day 1=Mon, start minute, end minute, building, weeks: 0 every, 1 odd, 2 even] */
export type Meeting = [number, number, number, number, string, number]

export interface Section {
  n: string // LEC0101
  k: string // LEC | TUT | PRA
  t: Meeting[]
  i: string[]
  e: number
  m: number
  w: number
  wl: boolean
  d: string[]
  l?: string[]
  x?: string
}

export interface Course {
  id: string // CSC110Y1-F
  code: string
  sec: 'F' | 'S' | 'Y'
  name: string
  campus: string
  div: string
  dept: string
  cr: number
  lvl: number
  br: string[]
  S: Section[]
}

export interface Details { desc: string; pre: string; co: string; ex: string; rec: string; note: string }

export type Tree = string | { all: Tree[] } | { any: Tree[] }

export interface Requirement {
  years: number[] | null
  text: string
  rec?: boolean
  tree?: Tree
  pool?: string[]
  browse?: { subj: string[]; lvls: number[] }
  sub?: string[]
}

export interface Program { code: string; name: string; type: string; url: string; enrol: string[]; reqs: Requirement[] }

/** ISO dates. `off` lists inclusive ranges with no classes. */
export interface TermDates { start: string; end: string; off: [string, string][]; estimated?: boolean }

export interface Meta {
  synced: string
  terms: { code: string; name: string; dates: TermDates }[]
  divisions: { label: string; value: string }[]
  breadths: { label: string; value: string; div: string }[]
}

/** A course on the timetable: chosen section per kind, and which kinds are locked. */
export interface Pick { id: string; div: string; sel: Record<string, string>; lock: string[] }
export interface Block { id: string; term: 0 | 1 | 2; day: number; start: number; end: number }
