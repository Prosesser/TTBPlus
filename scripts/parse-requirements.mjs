// Turns the Academic Calendar's requirement prose into structured items.
// Item: { years, text, rec, tree?, pool?, browse? }
//   tree   = code | { all: [...] } | { any: [...] }
//   pool   = codes to choose from when the text is "x credits from ..."
//   browse = open-ended rules such as "any 300-level CSC course"
import { parse } from 'node-html-parser'

const CODE = /(?<![A-Z])[A-Z]{3}(?:\d{3}|[A-D]\d{2})[HY]\d(?!\d)/g
const BLOCK = new Set(['P', 'LI', 'UL', 'OL', 'DIV', 'BR', 'H2', 'H3', 'H4', 'H5', 'TR', 'TD', 'TABLE', 'BLOCKQUOTE'])
export const codesIn = (s) => [...new Set(s.match(CODE) ?? [])]

export function lines(html) {
  const out = []
  let buf = ''
  const flush = (depth) => {
    const t = buf.replace(/[\u200b\s]+/g, ' ').replace(/\s+([,;:)\]])/g, '$1').replace(/([([])\s+/g, '$1').trim()
    if (t) out.push({ t, depth })
    buf = ''
  }
  const walk = (node, depth) => {
    for (const c of node.childNodes) {
      if (c.nodeType === 3) buf += c.text
      else if (BLOCK.has(c.tagName)) {
        flush(depth)
        const inner = c.tagName === 'UL' || c.tagName === 'OL' ? depth + 1 : depth
        walk(c, inner)
        flush(inner)
      } else walk(c, depth)
    }
  }
  walk(parse(html), 0)
  flush(0)
  return out
}

const WORDS = { first: [1], second: [2], third: [3], fourth: [4], early: [1, 2], any: [1, 2, 3, 4] }
export function yearHeading(t) {
  const m = t.match(/^(?:\d+\.\s*)?(?:to be completed before the end of )?((?:first|second|third|fourth|higher|upper|later|early|any|subsequent)\b[^:]{0,60}?\byears?\b|years? \d)[^:]{0,60}(?::|$)/i)
  if (!m || codesIn(m[0]).length) return null
  const h = m[0].toLowerCase()
  const ys = new Set()
  for (const w in WORDS) if (new RegExp(`\\b${w}\\b`).test(h)) WORDS[w].forEach((y) => ys.add(y))
  const nums = h.match(/^(?:\d+\.\s*)?years? (\d)(?:\s*(?:-|–|or|and|&|,)\s*(\d))?/)
  if (nums) {
    ys.add(+nums[1])
    if (nums[2]) for (let y = +nums[1]; y <= +nums[2]; y++) ys.add(y)
  }
  if (/\b(higher|upper|later|subsequent)\b/.test(h)) for (let y = Math.min(3, ...[...ys].map((y) => y + 1)); y <= 4; y++) ys.add(y)
  return { years: [...ys].filter((y) => y >= 1 && y <= 4).sort(), rest: t.slice(m[0].length).trim(), rec: /recommended/.test(h), open: /\b(higher|upper|later|subsequent)\b/.test(h) && !nums && !/first|second|third|fourth/.test(h) }
}

export function tree(s) {
  // "A (or) B AND C (or) D": the bracketed "or" separates whole alternatives.
  const alts = s.split(/\(\s*or\s*\)/i)
  if (alts.length > 1) return { any: alts.map(tree).filter(Boolean) }
  const toks = s.replace(/\(\s*[\d.]+%[^)]*\)/g, '').match(/(?<![A-Z])[A-Z]{3}(?:\d{3}|[A-D]\d{2})[HY]\d(?!\d)|[/,;+&()[\]]|\b(?:and|or)\b/gi)?.map((t) => (/^(and|or)$/i.test(t) ? t.toLowerCase() : t)) ?? []
  let i = 0
  const pack = (k, xs) => {
    const flat = xs.filter(Boolean).flatMap((x) => (x[k] ? x[k] : [x]))
    const uniq = [...new Map(flat.map((x) => [JSON.stringify(x), x])).values()]
    return uniq.length > 1 ? { [k]: uniq } : uniq[0] ?? null
  }
  const atom = () => {
    const t = toks[i]
    if (t === '(' || t === '[') {
      i++
      const e = all()
      if (toks[i] === ')' || toks[i] === ']') i++
      return e
    }
    if (t && /^[A-Z]{3}/.test(t)) return i++, t
    return null
  }
  const any = () => {
    const xs = [atom()]
    while (toks[i] === '/' || toks[i] === 'or') i++, xs.push(atom())
    return pack('any', xs)
  }
  const all = () => {
    const xs = [any()]
    while (i < toks.length && toks[i] !== ')' && toks[i] !== ']') {
      if (/^[,;+&]$|^and$/.test(toks[i])) i++
      const at = i
      xs.push(any())
      if (i === at && toks[i] !== ')' && toks[i] !== ']' && !/^[,;+&]$|^and$/.test(toks[i] ?? '')) i++
    }
    return pack('all', xs)
  }
  const parts = []
  while (i < toks.length) {
    parts.push(all())
    if (toks[i] === ')' || toks[i] === ']') i++
  }
  return pack('all', parts)
}

function browse(t) {
  const m = t.match(/((?:[1-4]00\s*-?\s*(?:level|series)?\+?\s*(?:\/|,|or|and|-|–)?\s*(?:or |and )?)+)-?\s*(?:level|series)/i)
  if (!m) return
  const lvls = [...new Set((m[1].match(/[1-4](?=00)/g) ?? []).map(Number))]
  if (/\+|or higher|or above/.test(t.slice(m.index, m.index + m[0].length + 20))) for (let l = Math.min(...lvls); l <= 4; l++) if (!lvls.includes(l)) lvls.push(l)
  const subj = [...new Set(t.match(/\b[A-Z]{3}\b(?!\d)/g) ?? [])].filter((s) => !['GPA', 'ALL', 'ANY', 'NOT', 'AND', 'THE', 'FCE'].includes(s))
  return subj.length ? { subj, lvls: lvls.sort() } : undefined
}

const LONG = 9
const PICK = /credits?\b[^.;]*\b(from|of|chosen|selected|in)\b|\b(one|two|three|four|five|any|either) (?:\w+ )?(?:of|from)\b|\bchoose\b|\bchosen\b|\bselected\b|\bat least\b|, or\b|\bany\b/i
const ALL = /\brequired\b|\ball of\b|\bcore\b/i
const RULE = /\bno more than\b|\bcannot\b|\bmay not\b|\bmaximum\b|\bnot (?:be )?(?:count|permitted|eligible)|\bexclu|\bin place of\b|\bsubstitut|\bstudents? (?:who|with|are|in|should|may)\b|\bplease\b/i

export function requirements(html) {
  const items = []
  let years = null, rec = false, notes = false, open = null
  const higher = new Set()
  let hasSecond = false
  for (let { t, depth } of lines(html)) {
    const h = yearHeading(t)
    if (h) {
      ;({ years, rec } = h)
      if (h.open) higher.add(years)
      else if (years.includes(2)) hasSecond = true
      notes = false
      open = null
      t = h.rest
      if (!t) continue
    }
    if (/^notes?\b|^students .*option to enrol|^description of|^recommended preparation/i.test(t)) { notes = true; open = null }
    if (notes) continue
    const codes = codesIn(t)
    if (/^(\*|transfer credits|students )/i.test(t) || (!codes.length && !browse(t) && t.length > 220)) continue
    if (open && depth > open.depth) {
      // A list under "1.0 credit from:" is one choice, not several requirements.
      if (!RULE.test(t)) {
        open.item.pool = [...new Set([...open.item.pool, ...codes])]
        if (codes.length || t.length < 120) open.item.sub.push(t)
        open.item.browse ??= browse(t)
      }
      continue
    }
    open = null
    const isPick = PICK.test(t)
    if (RULE.test(t) && !/must|required|include/i.test(t)) continue
    if (/[:.]$|following|below/.test(t) && isPick && !ALL.test(t) && /:$|following|below|group|list/i.test(t)) {
      const item = { years, text: t, rec, pool: codes, browse: browse(t), sub: [] }
      items.push(item)
      open = { depth, item }
      continue
    }
    const b = browse(t)
    if (!codes.length) {
      if (b || (isPick && /\d\.\d credit/.test(t) && !/^\(?[\d.]+(?:-[\d.]+)? credits/.test(t))) items.push({ years, text: t, rec, browse: b })
      continue
    }
    const residue = t.replace(CODE, '').replace(/\([^)]*\)/g, '').replace(/[^a-z]/gi, '').length
    // "(MAT237Y1 recommended)" is advice about a requirement, not a separate course.
    const core = t.replace(/\([^()]*(?:\([^()]*\)[^()]*)*\brecommended\b[^()]*\)/gi, '')
    const advice = !codesIn(core).length
    const recommended = rec || advice || /\brecommended\b/i.test(core)
    if (isPick || residue > 90 || b) items.push({ years, text: t, rec: recommended, pool: codes, browse: b })
    else {
      const parsed = tree(advice ? t : core)
      // Nobody has to take a dozen-plus courses from one line: that's a list of eligible courses.
      if (parsed?.all?.length > LONG) items.push({ years, text: 'Eligible courses for this program (see the official page for how many you need)', rec: recommended, pool: codes })
      else {
        // "Linguistics: A; B; C; D" is a theme to pick from, and so is a long list with no year on it.
        const label = /^(?:\d+\.\s*|\([a-z]\)\s*)?[A-Z][^:\d]{3,80}:/.test(t) && !/mandatory|required|core|credit|complet/i.test(t)
        const n = parsed?.all?.length ?? 0
        if ((label && n > 3) || (!years && n > 5 && !/mandatory|required/i.test(t))) items.push({ years, text: t, rec: recommended, pool: codes })
        else items.push({ years, text: t, rec: recommended, tree: parsed })
      }
    }
  }
  // "Higher Years" straight after "First Year" covers second year too.
  if (!hasSecond) for (const x of items) if (higher.has(x.years)) x.years = [2, 3, 4]
  return items.filter((x) => x.tree || x.browse || x.pool?.length || x.text).map(({ sub, ...x }) => {
    if (x.pool && !x.pool.length) delete x.pool
    if (!x.rec) delete x.rec
    if (sub?.length) x.sub = sub.slice(0, 30)
    return x
  })
}
