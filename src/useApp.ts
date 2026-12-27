import { createContext, useContext, useMemo, useState } from 'react'
import type { Course } from './types'
import { useData } from './lib/data'
import { type Fit, type SectionFilter, Timetable, isFull } from './lib/schedule'
import { useStore } from './lib/store'

export type Space = 'all' | 'open' | 'waitlist'
const ALLOW: Record<Space, SectionFilter | undefined> = {
  all: undefined,
  open: (s) => s.k !== 'LEC' || !isFull(s),
  waitlist: (s) => s.k !== 'LEC' || !isFull(s) || s.wl,
}

export function useAppValue() {
  const state = useStore()
  const data = useData([...state.divs, ...state.picks.map((p) => p.div)])
  const [space, setSpace] = useState<Space>('all')
  const [onlyFits, setOnlyFits] = useState(false)
  const [swaps, setSwaps] = useState(true)
  const allow = ALLOW[space]
  const { courses } = data
  const tt = useMemo(() => new Timetable(state.picks, state.blocks, courses), [state.picks, state.blocks, courses])
  // One result per course per timetable, shared by badges and filters.
  const fitOf = useMemo(() => {
    const memo = new Map<string, Fit>()
    return (c: Course) => {
      let f = memo.get(c.id)
      if (!f) memo.set(c.id, (f = tt.fit(c, allow)))
      return f
    }
  }, [tt, allow])
  const passes = (c: Course) => {
    if (!onlyFits) return true
    const f = fitOf(c)
    return f === 'added' || f === 'fits' || (swaps && f === 'swap')
  }
  return { state, data, tt, allow, fitOf, passes, space, setSpace, onlyFits, setOnlyFits, swaps, setSwaps }
}

export const Ctx = createContext<ReturnType<typeof useAppValue> | null>(null)
export const useApp = () => useContext(Ctx)!
