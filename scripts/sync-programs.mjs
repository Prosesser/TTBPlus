// Pulls every Arts & Science program from the Academic Calendar into public/data/programs.json.
import { writeFile, mkdir } from 'node:fs/promises'
import { parse } from 'node-html-parser'
import { requirements, lines } from './parse-requirements.mjs'

const BASE = 'https://artsci.calendar.utoronto.ca'
const OUT = new URL('../public/data/', import.meta.url)
const TYPES = { SPE: 'Specialist', MAJ: 'Major', MIN: 'Minor', FOC: 'Focus', CER: 'Certificate' }

const page = async (n) => {
  const r = await fetch(`${BASE}/search-programs?page=${n}`)
  if (!r.ok) throw new Error(`HTTP ${r.status} on page ${n}`)
  return r.text()
}

const programs = new Map()
let last = 0
for (let n = 0; n <= last; n++) {
  const html = await page(n)
  for (const m of html.matchAll(/\?page=(\d+)/g)) last = Math.max(last, +m[1])
  const root = parse(html)
  for (const h of root.querySelectorAll('.js-views-accordion-group-header')) {
    const row = h.nextElementSibling
    const m = h.textContent.trim().match(/^(.*?)\s*-\s*(AS([A-Z]{3})\w+)$/)
    if (!m || !row) continue
    const field = (f) => row.querySelector(`.views-field-field-${f} .field-content`)?.innerHTML ?? ''
    programs.set(m[2], {
      code: m[2], name: m[1], type: TYPES[m[3]] ?? 'Other', url: `${BASE}/program/${m[2].toLowerCase()}`,
      enrol: lines(field('enrolment-requirements')).map((l) => l.t).slice(0, 14),
      reqs: requirements(field('completion-requirements')),
    })
  }
}
const out = [...programs.values()].sort((a, b) => a.name.localeCompare(b.name))
const bad = out.filter((p) => !p.reqs.length).length
// If the calendar's layout changes, keep the last good copy and fail loudly.
if (out.length < 300 || bad > out.length * 0.1) throw new Error(`Only read ${out.length} programs, ${bad} without requirements. Not saving.`)
await mkdir(OUT, { recursive: true })
await writeFile(new URL('programs.json', OUT), JSON.stringify(out))
console.log(`${out.length} programs, ${bad} without parsed requirements`)
