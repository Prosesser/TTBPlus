// First and last day of classes, study breaks and holidays for each term.
// Source: the Engineering calendar, which also lists the Arts & Science dates.
import { parse } from 'node-html-parser'

const URL_ = 'https://engineering.calendar.utoronto.ca/sessional-dates'
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const DAY = 864e5
const iso = (t) => new Date(t).toISOString().slice(0, 10)
const day = (y, m, d) => Date.UTC(y, m - 1, d)
const weekday = (t) => (new Date(t).getUTCDay() + 6) % 7 // 0 = Monday
/** nth Monday of a month; n = -1 means the last one. */
function monday(y, m, n) {
  if (n < 0) { const last = Date.UTC(y, m, 0); return last - weekday(last) * DAY }
  const first = day(y, m, 1)
  return first + (((7 - weekday(first)) % 7) + (n - 1) * 7) * DAY
}
function goodFriday(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25)
  const h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  return day(y, Math.floor(n / 31), (n % 31) + 1) - 2 * DAY
}

/** Usual UofT pattern, used only until the official dates are posted. */
export function estimate(code) {
  const y = +code.slice(0, 4)
  if (code[4] === '9') {
    const start = monday(y, 9, 1) + DAY
    return { start: iso(start), end: iso(start + 90 * DAY), off: [[iso(monday(y, 10, 2)), iso(monday(y, 10, 2))], [iso(monday(y, 10, -1)), iso(monday(y, 10, -1) + 4 * DAY)]], estimated: true }
  }
  let start = monday(y, 1, 1)
  if (start < day(y, 1, 5)) start += 7 * DAY
  const family = monday(y, 2, 3)
  return { start: iso(start), end: iso(start + 91 * DAY), off: [[iso(family), iso(family + 4 * DAY)], [iso(goodFriday(y)), iso(goodFriday(y))]], estimated: true }
}

function range(text, y) {
  const m = text.toLowerCase().match(/([a-z]+) (\d{1,2})(?:,? \d{4})?(?:\s*[-–]\s*(?:([a-z]+) )?(\d{1,2}))?/)
  const mo = m && MONTHS.indexOf(m[1])
  if (!m || mo < 0) return null
  const from = day(y, mo + 1, +m[2])
  return [from, m[4] ? day(y, (m[3] ? MONTHS.indexOf(m[3]) : mo) + 1, +m[4]) : from]
}

export function parseDates(html, code) {
  const y = +code.slice(0, 4)
  const fall = code[4] === '9'
  const head = new RegExp(`${y}\\s+${fall ? 'Fall' : 'Winter'}\\s+Term`, 'i')
  const root = parse(html)
  const rows = []
  let on = false
  for (const el of root.querySelectorAll('h1,h2,h3,h4,h5,caption,strong,tr')) {
    const text = el.textContent.replace(/[\s\u00a0]+/g, ' ').trim()
    if (el.tagName !== 'TR') {
      if (/\b20\d\d\s+(Fall|Winter|Summer)\s+(Term|Session)/i.test(text)) on = head.test(text)
      continue
    }
    const cells = el.querySelectorAll('td,th').map((c) => c.textContent.replace(/&amp;/g, '&').replace(/[\s\u00a0]+/g, ' ').trim())
    if (on && cells.length > 1) {
      const r = range(cells[0], y)
      if (r) rows.push({ r, t: cells.slice(1).join(' ') })
    }
  }
  const AS = /arts & science|a&s/i
  const start = rows.find((x) => AS.test(x.t) && /courses begin/i.test(x.t))?.r[0]
  const last = rows.filter((x) => /last day of/i.test(x.t) && /classes|lectures/i.test(x.t))
  const end = (last.find((x) => /last day of [^.]*arts & science/i.test(x.t)) ?? last[0])?.r[0]
  // A term is 12 to 15 weeks; anything else means the page was misread.
  if (!start || !end || end - start < 80 * DAY || end - start > 110 * DAY) return null
  const seen = new Set()
  const off = rows
    .filter((x) => /university closed/i.test(x.t) || (/study break/i.test(x.t) && /no /i.test(x.t)))
    .filter((x) => x.r[0] >= start && x.r[1] >= x.r[0] && x.r[1] <= end)
    .map((x) => x.r.map(iso))
    .filter((r) => !seen.has(r.join()) && seen.add(r.join()))
  return { start: iso(start), end: iso(end), off }
}

/** Official dates if posted, else what we already had for this term, else an estimate. */
export async function termDates(codes, previous = []) {
  let html = ''
  try {
    const r = await fetch(URL_)
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    html = await r.text()
  } catch (e) {
    console.warn(`Term dates page unavailable (${e.message})`)
  }
  return codes.map((code) => {
    const old = previous.find((t) => t.code === code)?.dates
    return (html && parseDates(html, code)) || (old && !old.estimated ? old : estimate(code))
  })
}
