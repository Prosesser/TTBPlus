// Pulls every course from the public Timetable Builder API into public/data.
// Usage: npm run sync:courses [-- ARTSC ERIN]
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { parse } from 'node-html-parser'
import { termDates } from './term-dates.mjs'

const API = 'https://api.easi.utoronto.ca/ttb'
const OUT = new URL('../public/data/', import.meta.url)
const HEADERS = { Accept: 'application/json', 'Content-Type': 'application/json' }
const PARALLEL = 4

async function request(path, body, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(API + path, body ? { method: 'POST', headers: HEADERS, body: JSON.stringify(body) } : { headers: HEADERS })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return (await r.json()).payload
    } catch (e) {
      if (i >= tries) throw e
      await new Promise((r) => setTimeout(r, 1000 * i))
    }
  }
}

const text = (html) =>
  html ? parse(html.replace(/<\/(p|li|div)>|<br\s*\/?>/gi, '$& ')).textContent.replace(/[\u200b\s]+/g, ' ').trim() : ''

const MODES = { INPER: 'In Person', HYBR: 'Hybrid', SYNC: 'Online Synchronous', ASYNC: 'Online Asynchronous', SYNIF: 'Online Synchronous (with in-person assessments)', ASYIF: 'Online Asynchronous (with in-person assessments)' }
const WEEKS = { FIRST_AND_THIRD_WEEK: 1, SECOND_AND_FOURTH_WEEK: 2 }

function compact(c, terms) {
  const info = c.cmCourseInfo ?? {}
  const sections = c.sections
    .filter((s) => s.cancelInd !== 'Y')
    .map((s) => ({
      n: s.name,
      k: s.teachMethod,
      t: s.meetingTimes
        .filter((m) => terms.includes(m.sessionCode))
        .map((m) => [terms.indexOf(m.sessionCode), m.start.day, m.start.millisofday / 60000, m.end.millisofday / 60000, m.building?.buildingCode ?? '', WEEKS[m.repetitionTime] ?? 0]),
      i: s.instructors.map((p) => `${p.firstName} ${p.lastName}`.trim()),
      e: s.currentEnrolment,
      m: s.maxEnrolment,
      w: s.currentWaitlist,
      wl: s.waitlistInd === 'Y',
      d: [...new Set(s.deliveryModes.map((d) => MODES[d.mode] ?? d.mode))],
      l: s.linkedMeetingSections?.map((x) => x.teachMethod + x.sectionNumber),
      x: text(s.notes?.map((n) => n.content).join(' ')) || undefined,
    }))
    .sort((a, b) => a.n.localeCompare(b.n))
  if (!sections.length) return null
  const digit = c.code.match(/^[A-Z]{3}(\d|[A-D])/)?.[1] ?? '1'
  return {
    main: {
      id: `${c.code}-${c.sectionCode}`,
      code: c.code,
      sec: c.sectionCode,
      name: c.name,
      campus: c.campus,
      div: c.faculty?.code,
      dept: c.department?.name ?? '',
      cr: c.maxCredit || (c.code[6] === 'Y' ? 1 : 0.5),
      lvl: 'ABCD'.includes(digit) ? 'ABCD'.indexOf(digit) + 1 : Math.min(+digit, 5),
      br: (c.breadths ?? []).flatMap((b) => b.breadthTypes.map((t) => t.code)),
      S: sections,
    },
    details: {
      desc: text(info.description),
      pre: text(info.prerequisitesText),
      co: text(info.corequisitesText),
      ex: text(info.exclusionsText),
      rec: text(info.recommendedPreparation),
      note: text((c.notes ?? []).map((n) => n.content).join(' ')),
    },
  }
}

const readJson = (name) => readFile(new URL(name, OUT), 'utf8').then(JSON.parse, () => null)
const ref = await request('/reference-data')
const before = await readJson('meta.json')

// The API can list summer too. This app plans Fall-Winter, so use the newest one listed.
const group = [...new Set(ref.currentSessions.map((s) => s.group))].filter((g) => /^FallWinter-/.test(g)).sort().at(-1)
if (!group) {
  console.log('No Fall-Winter session is listed right now. Keeping the current data.')
  process.exit(0)
}
const sessions = ref.currentSessions.filter((s) => !s.header && s.group === group)
const terms = [...new Set(sessions.flatMap((s) => s.value.split('-')))].sort()
if (terms.length !== 2 || terms[0][4] !== '9' || terms[1][4] !== '1') throw new Error(`Unexpected terms: ${terms}`)
const sameYear = before?.terms.map((t) => t.code).join() === terms.join()
const only = process.argv.slice(2)
const divisions = ref.divisions.filter((d) => !only.length || only.includes(d.value))
const files = []

for (const div of divisions) {
  const query = (page) => request('/getPageableCourses', {
    courseCodeAndTitleProps: { courseCode: '', courseTitle: '', courseSectionCode: '', searchCourseDescription: false },
    departmentProps: [], campuses: [], sessions: sessions.map((s) => s.value), requirementProps: [], instructor: '',
    courseLevels: [], deliveryModes: [], dayPreferences: [], timePreferences: [], divisions: [div.value], creditWeights: [],
    availableSpace: false, waitListable: false, page, pageSize: 20, direction: 'asc',
  }).then((p) => p?.pageableCourse ?? { total: 0, courses: [] })
  const first = await query(1)
  const pages = Array.from({ length: Math.max(0, Math.ceil(first.total / 20) - 1) }, (_, i) => i + 2)
  const raw = [...first.courses]
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    for (let p; (p = pages.shift()); ) raw.push(...(await query(p)).courses)
  }))
  const byId = new Map()
  const details = {}
  for (const c of raw) {
    const r = compact(c, terms)
    if (!r) continue
    byId.set(r.main.id, r.main)
    details[r.main.id] = r.details
  }
  const courses = [...byId.values()].sort((a, b) => a.id.localeCompare(b.id))

  // Same order every run, so the daily commit holds only real changes.
  const sorted = Object.fromEntries(courses.map((c) => [c.id, details[c.id]]))

  // Guards for running unattended: a half-answered request must never replace good data.
  const old = (await readJson(`courses-${div.value}.json`)) ?? []
  if (raw.length < first.total * 0.98) throw new Error(`${div.value}: only got ${raw.length} of ${first.total} courses`)
  if (!sameYear && before && div.value === 'ARTSC' && courses.length < 1000) {
    console.log(`The ${terms[0].slice(0, 4)} timetable isn't fully posted yet (${courses.length} courses). Keeping the current data.`)
    process.exit(0)
  }
  if (sameYear && courses.length < old.length * 0.6) throw new Error(`${div.value}: dropped from ${old.length} to ${courses.length} courses, which looks wrong`)

  const now = new Set(courses.map((c) => c.id))
  const was = new Set(old.map((c) => c.id))
  const added = courses.filter((c) => !was.has(c.id)).length
  const removed = old.filter((c) => !now.has(c.id)).length
  console.log(`${div.value}: ${courses.length} offered, ${added} added, ${removed} removed`)
  files.push([`courses-${div.value}.json`, courses], [`details-${div.value}.json`, sorted])
}

const list = (k) => ref[k].filter((x) => !x.header).map((x) => ({ label: x.label.trim(), value: x.value }))
const breadths = ref.requirements.filter((x) => !x.header).map((x) => ({ label: x.label.trim(), value: x.value, div: x.metadata.name }))
const dates = await termDates(terms, before?.terms)
files.push(['meta.json', {
  synced: new Date().toISOString(),
  terms: terms.map((code, i) => ({ code, name: `${i ? 'Winter' : 'Fall'} ${code.slice(0, 4)}`, dates: dates[i] })),
  divisions: list('divisions'), breadths,
}])

// Everything checked out, so write it all in one go.
await mkdir(OUT, { recursive: true })
for (const [name, value] of files) await writeFile(new URL(name, OUT), JSON.stringify(value))
dates.forEach((d, i) => console.log(`${terms[i]}: classes ${d.start} to ${d.end}${d.estimated ? ' (estimated)' : ''}`))
