import { useId, useMemo, useRef, useState } from 'react'
import { Icon } from './Icons'

export interface Option { value: string; label: string; hint?: string }

/** Multi-select with removable chips, like the official builder's fields, plus type-to-search. */
export function Combo({ label, options, value, onChange, placeholder, single, max = 60 }: {
  label: string; options: Option[]; value: string[]; onChange: (v: string[]) => void; placeholder?: string; single?: boolean; max?: number
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [at, setAt] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    return options.filter((o) => words.every((w) => (o.label + ' ' + (o.hint ?? '')).toLowerCase().includes(w))).slice(0, max)
  }, [options, q, max])
  const pick = (v: string) => {
    onChange(value.includes(v) ? value.filter((x) => x !== v) : single ? [v] : [...value, v])
    setQ('')
    if (single) setOpen(false)
  }
  const active = Math.min(at, shown.length - 1)
  const byValue = new Map(options.map((o) => [o.value, o]))
  return (
    <div className="field" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) { setOpen(false); setQ('') } }}>
      <label htmlFor={id}>{label}</label>
      <div className="combo" onMouseDown={(e) => { if (!(e.target as HTMLElement).closest('button,input')) { e.preventDefault(); input.current?.focus(); setOpen(true) } }}>
        {value.map((v) => (
          <span className="chip" key={v}>{byValue.get(v)?.label ?? v}
            <button type="button" aria-label={`Remove ${byValue.get(v)?.label ?? v}`} onClick={() => onChange(value.filter((x) => x !== v))}><Icon name="x" size={12} /></button>
          </span>
        ))}
        <input ref={input} id={id} role="combobox" aria-expanded={open} aria-controls={id + 'l'} aria-autocomplete="list" autoComplete="off"
          aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
          value={q} placeholder={value.length ? '' : placeholder ?? 'Select an option'}
          onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
          onChange={(e) => { setQ(e.target.value); setAt(0); setOpen(true) }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true); setAt(Math.max(0, Math.min(shown.length - 1, active + (e.key === 'ArrowDown' ? 1 : -1)))) }
            else if (e.key === 'Enter' && open && shown[active]) { e.preventDefault(); pick(shown[active].value) }
            else if (e.key === 'Escape') setOpen(false)
            else if (e.key === 'Backspace' && !q && value.length) onChange(value.slice(0, -1))
          }} />
        <Icon name="updown" size={14} />
      </div>
      {open && (
        <ul className="menu" role="listbox" id={id + 'l'} aria-label={label}>
          {shown.map((o, i) => (
            <li key={o.value} id={`${id}-${i}`} role="option" aria-selected={value.includes(o.value)} className={i === active ? 'on' : ''}
              ref={(el) => { if (i === active && el) el.scrollIntoView({ block: 'nearest' }) }}
              onMouseDown={(e) => e.preventDefault()} onMouseMove={() => setAt(i)} onClick={() => pick(o.value)}>
              <span>{o.label}</span>{value.includes(o.value) ? <Icon name="check" size={14} /> : o.hint && <small>{o.hint}</small>}
            </li>
          ))}
          {!shown.length && <li className="none">Nothing matches “{q}”</li>}
        </ul>
      )}
    </div>
  )
}
