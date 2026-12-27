import { useMemo } from 'react'
import { useApp } from '../useApp'
import { update } from '../lib/store'
import { Combo } from './Combo'

const YEARS = ['1st year', '2nd year', '3rd year', '4th year']

export function ProgramPicker() {
  const { state, data } = useApp()
  const options = useMemo(() => data.programs.map((p) => ({ value: p.code, label: p.name, hint: p.type })), [data.programs])
  return (
    <>
      <div className="field year">
        <span className="label" id="year-label">Year</span>
        <div className="seg" role="group" aria-labelledby="year-label">
          {YEARS.map((y, i) => <button key={y} type="button" aria-pressed={state.year === i + 1} onClick={() => update({ year: i + 1 })}>{y}</button>)}
        </div>
      </div>
      <Combo label="Program (major, minor or specialist)" options={options} max={500} value={state.programs} placeholder={data.programs.length ? 'Try “Computer Science” or “Economics”' : 'Loading programs'}
        onChange={(programs) => update({ programs })} />
    </>
  )
}
