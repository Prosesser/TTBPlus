import { useEffect, useMemo } from 'react'
import { useApp } from '../useApp'
import type { Pick } from '../types'
import { go } from '../router'
import { Timetable, solve } from '../lib/schedule'
import { FitBadge } from './CourseRow'
import { Grid } from './Grid'
import { Icon } from './Icons'
import { Link, Nav } from './Nav'
import { WeekField } from './WeekField'
import { ProgramPicker } from './ProgramPicker'

// Real courses, arranged live by the same solver the builder uses.
const SAMPLE = ['CSC110Y1-F', 'MAT148H1-F', 'MAT223H1-F', 'AST101H1-F']
const CHECK = ['ECO101H1-F', 'PSY100H1-F', 'PHL100Y1-Y', 'CLA160H1-F', 'SOC100H1-F', 'BIO120H1-F']

export function Landing() {
  const { state, data } = useApp()
  useEffect(() => { document.title = 'TTB+ | UofT timetable planner' }, [])
  const sample = useMemo<Pick[]>(() => {
    const entries = SAMPLE.map((id) => data.courses.get(id)).filter((c) => c !== undefined).map((course) => ({ course }))
    const found = entries.length ? solve(entries, 0n) : null
    return found ? entries.map((e, i) => ({ id: e.course.id, div: 'ARTSC', sel: found[i], lock: i === 0 ? ['LEC'] : [] })) : []
  }, [data.courses])
  const checks = useMemo(() => {
    const tt = new Timetable(sample, [], data.courses)
    return sample.length ? CHECK.flatMap((id) => { const c = data.courses.get(id); return c ? [{ c, fit: tt.fit(c) }] : [] }).slice(0, 5) : []
  }, [sample, data.courses])
  const total = [...data.courses.values()].filter((c) => c.div === 'ARTSC').length
  const ready = !!state.year && state.programs.length > 0
  return (
    <div className="landing">
      <Nav><a href="#how">How it works</a><a href="#rearrange">Rearrange</a><Link to="/builder" className="btn">Open the builder</Link></Nav>
      <main>
        <section className="hero">
          <WeekField />
          <h1>Build a UofT timetable that actually fits.</h1>
          <p>Tell TTB+ your year and program. It shows the courses you need, then hides the ones that clash with what you’ve already picked.</p>
          <form className="start" onSubmit={(e) => { e.preventDefault(); go('/builder') }}>
            <ProgramPicker />
            <button className="btn big">{ready ? 'Show my courses' : 'Skip to the builder'}</button>
          </form>
          <p className="strip">{total ? `${total.toLocaleString()} Arts & Science courses` : 'Loading courses'} | {data.programs.length || 'All'} programs | No account</p>
        </section>

        <section className="window" aria-label="Example timetable">
          {sample.length ? <Grid title={data.meta?.terms[0].name ?? 'Fall'} term={0} picks={sample} blocks={[]} byId={data.courses} /> : <div className="skeleton tall" />}
        </section>

        <section className="feature" id="how">
          <div><h2>Your requirements, already looked up</h2>
            <p>More than 400 Arts & Science majors, minors and specialists are in here, read from the Academic Calendar. When the calendar gives you a choice, you see each option side by side, with what’s offered this year.</p></div>
          <div className="key demo">
            <p className="demo-h">Computer Science Major, 1st year</p>
            <div className="any"><p className="any-h">Pick one option</p>
              <div className="path"><p className="path-h">Option 1: take all of these</p><p className="codes"><span>CSC108H1</span><span>CSC148H1</span><span>CSC165H1 or CSC240H1</span></p></div>
              <div className="path"><p className="path-h">Option 2: take all of these</p><p className="codes"><span>CSC110Y1</span><span>CSC111H1</span></p></div>
            </div>
          </div>
        </section>

        <section className="feature flip">
          <div><h2>See what fits before you add it</h2>
            <p>TTB+ tries every combination of lectures, tutorials and practicals against your timetable. Flip one switch and anything that can’t work disappears. These results are for the sample timetable above.</p></div>
          <div className="key demo">
            {checks.map(({ c, fit }) => <div className="demo-row" key={c.id}><span><b>{c.code} {c.sec}:</b> {c.name}</span><FitBadge fit={fit} /></div>)}
            {!checks.length && <div className="skeleton tall" />}
          </div>
        </section>

        <section className="feature" id="rearrange">
          <div><h2>Lock what you love, move the rest</h2>
            <p>Got the section you wanted? Lock it. Then ask for later starts, fewer gaps or fewer days on campus, and only the unlocked sections change. Don’t like the result? Undo it.</p></div>
          <div className="key demo locks">
            <div className="ev locked"><div className="ev-main"><b>CSC110Y1</b><b>LEC0101 F</b><span>Stays put</span></div><div className="ev-act"><Icon name="lock" /></div></div>
            <div className="ev tut"><div className="ev-main"><b>MAT223H1</b><b>TUT0201 F</b><span>Free to move</span></div><div className="ev-act"><Icon name="unlock" /></div></div>
          </div>
        </section>

        <section className="last"><h2>Plan it here, then enrol on ACORN.</h2><Link to="/builder" className="btn big">Open the builder</Link></section>
      </main>
      <footer><p className="strip">Not affiliated with the University of Toronto | Data from the Timetable Builder and Academic Calendar{data.meta && ` | Updated ${new Date(data.meta.synced).toLocaleDateString('en-CA')}`}</p></footer>
    </div>
  )
}
