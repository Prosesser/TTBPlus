import type { Block, Course, Pick } from '../types'
import { DAY_NAMES, clock, sectionsOf } from '../lib/schedule'
import { Icon } from './Icons'

interface Item { key: string; day: number; a: number; b: number; lane: number; lanes: number; clash: boolean; weeks: number; course?: Course; kind?: string; name?: string; bldg?: string; locked?: boolean; block?: Block }

function layout(items: Item[]) {
  for (let d = 1; d <= 7; d++) {
    const list = items.filter((i) => i.day === d).sort((x, y) => x.a - y.a || y.b - x.b)
    let group: Item[] = []
    let end = 0
    const close = () => group.forEach((g) => (g.lanes = Math.max(...group.map((x) => x.lane)) + 1))
    for (const it of list) {
      if (it.a >= end) { close(); group = []; end = 0 }
      while (group.some((g) => g.lane === it.lane && g.b > it.a)) it.lane++
      it.clash = group.some((g) => g.b > it.a && (!g.weeks || !it.weeks || g.weeks === it.weeks) && (g.clash = true))
      group.push(it)
      end = Math.max(end, it.b)
    }
    close()
  }
  return items
}

export function Grid({ title, term, picks, blocks, byId, onOpen, onLock, onRemove, onUnblock, hour = 60 }: {
  title: string; term: 0 | 1; picks: Pick[]; blocks: Block[]; byId: Map<string, Course>
  onOpen?: (id: string) => void; onLock?: (id: string, kind: string) => void; onRemove?: (id: string) => void; onUnblock?: (id: string) => void; hour?: number
}) {
  const items: Item[] = []
  const base = { lane: 0, lanes: 1, clash: false }
  for (const p of picks) {
    const course = byId.get(p.id)
    if (!course) continue
    for (const s of sectionsOf(p, course)) s.t.forEach(([t, day, a, b, bldg, weeks], i) => {
      if (t === term) items.push({ ...base, key: `${p.id}${s.n}${i}`, day, a, b, bldg, weeks, course, kind: s.k, name: s.n, locked: p.lock.includes(s.k) })
    })
  }
  for (const block of blocks) if (block.term === 2 || block.term === term) items.push({ ...base, key: block.id, day: block.day, a: block.start, b: block.end, weeks: 0, block })
  layout(items)
  const from = Math.min(540, ...items.map((i) => i.a)) - (onOpen ? 60 : 0)
  const first = Math.max(0, Math.floor(Math.min(from, 540) / 60))
  const last = Math.ceil(Math.max(onOpen ? 1080 : 960, ...items.map((i) => i.b)) / 60)
  const days = items.some((i) => i.day === 6) ? 6 : 5
  return (
    <section className="grid-wrap" aria-label={`${title} timetable`}>
      <h3>{title}</h3>
      <div className="grid" style={{ gridTemplateColumns: `44px repeat(${days}, minmax(0, 1fr))` }}>
        <div className="gh" />
        {Array.from({ length: days }, (_, d) => <div className="gh" key={d}><span className="long">{DAY_NAMES[d + 1]}</span><span className="short">{DAY_NAMES[d + 1].slice(0, 3)}</span></div>)}
        <div className="hours">{Array.from({ length: last - first }, (_, i) => <span key={i} style={{ height: hour }}>{clock((first + i) * 60).replace(/(am|pm)/, ' $1').toUpperCase()}</span>)}</div>
        {Array.from({ length: days }, (_, d) => (
          <div className="day" key={d} style={{ height: (last - first) * hour, backgroundSize: `100% ${hour / 2}px` }}>
            {items.filter((i) => i.day === d + 1).map((i) => {
              const style = { top: ((i.a - first * 60) / 60) * hour + 1, height: ((i.b - i.a) / 60) * hour - 2, left: `calc(${(100 / i.lanes) * i.lane}% + 1px)`, width: `calc(${100 / i.lanes}% - 2px)` }
              const when = `${DAY_NAMES[i.day]} ${clock(i.a)} to ${clock(i.b)}`
              if (i.block) return (
                <div className="ev blocked" key={i.key} style={style}><span>Blocked</span>
                  {onUnblock && <div className="ev-act"><button aria-label={`Remove blocked time, ${when}`} onClick={() => onUnblock(i.block!.id)}><Icon name="x" /></button></div>}
                </div>
              )
              const c = i.course!
              const body = <><b>{c.code}</b><b>{i.name} {c.sec}</b><span>{i.bldg}{i.weeks ? ' alt. weeks' : ''}</span></>
              return (
                <div className={`ev ${i.locked ? 'locked' : i.kind === 'LEC' ? 'lec' : 'tut'} ${i.clash ? 'clash' : ''}`} key={i.key} style={style} title={`${c.name}\n${when}${i.clash ? '\nConflicts with another class' : ''}`}>
                  {onOpen ? <button className="ev-main" onClick={() => onOpen(c.id)} aria-label={`${c.code} ${i.name}, ${when}${i.clash ? ', has a conflict' : ''}. Change section`}>{body}</button> : <div className="ev-main">{body}</div>}
                  {onLock && onRemove && (
                    <div className="ev-act">
                      <button aria-pressed={i.locked} aria-label={`${i.locked ? 'Unlock' : 'Lock'} ${c.code} ${i.name}`} title={i.locked ? 'Unlock' : 'Lock so it never moves'} onClick={() => onLock(c.id, i.kind!)}><Icon name={i.locked ? 'lock' : 'unlock'} /></button>
                      <button aria-label={`Remove ${c.code}`} title="Remove course" onClick={() => onRemove(c.id)}><Icon name="x" /></button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </section>
  )
}
