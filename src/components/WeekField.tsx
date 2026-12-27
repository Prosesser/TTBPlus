import { useEffect, useRef } from 'react'
import { useTheme } from '../theme'

const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }'

// A week grid full of class blocks. Every column slides at its own pace as the pointer
// moves, and blocks near the pointer light up.
const FRAG = `
precision highp float;
uniform vec2 res, mouse, spot;
uniform float light, dpr, settle;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float box(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y) / dpr;
  vec2 size = res / dpr;
  float W = clamp(size.x / 9., 84., 176.), H = 46.;
  float cx = px.x - size.x * .5 + W * .5;
  float col = floor(cx / W);
  float way = mod(col, 2.) * 2. - 1.;
  float pace = .55 + hash(vec2(col, 3.)) * .9;

  float y = px.y + way * pace * (mouse.y * 58. + mouse.x * 34.) + way * settle * (170. + 150. * pace) + hash(vec2(col, 9.)) * 400.;
  const float SPAN = 4.; // each block lives in its own four-hour slot
  float seg = floor(y / (H * SPAN));
  float h = hash(vec2(col, seg)), k = hash(vec2(seg, col + 40.)), tone = hash(vec2(col + 7., seg * 3.));
  float len = 1. + floor(h * 3.) * .5 + step(.72, k);
  float top = floor(k * (SPAN - len) * 2.) * .5;
  vec2 mid = vec2(W * .5, (top + len * .5) * H);
  vec2 local = vec2(mod(cx, W), y - seg * H * SPAN) - mid;
  vec2 half_ = vec2(W * .5 - 4., len * H * .5 - 3.);
  float d = box(local, half_, 10.);
  float on = step(.14, tone);
  float fill = (1. - smoothstep(-.7, .7, d)) * on;

  vec3 bg = mix(vec3(.016, .02, .024), vec3(.965, .965, .97), light);
  vec3 line = mix(vec3(.075, .09, .13), vec3(.87, .885, .92), light);
  float gx = min(mod(cx, W), W - mod(cx, W)), gy = mod(px.y, H);
  vec3 c = mix(bg, line, max(1. - smoothstep(.4, 1.1, gx), (1. - smoothstep(.4, 1.1, gy)) * .7));

  vec3 deep = mix(vec3(.02, .13, .36), vec3(.70, .80, .98), light);
  vec3 cobalt = mix(vec3(.07, .28, .78), vec3(.50, .67, .98), light);
  vec3 sky = mix(vec3(.33, .62, 1.), vec3(.24, .49, .96), light);
  vec3 b = mix(deep, cobalt, smoothstep(.2, .6, tone));
  b = mix(b, sky, smoothstep(.78, .9, tone));
  b *= mix(1.12 - .3 * (local.y / half_.y * .5 + .5), 1., light);

  float near = exp(-pow(length(px - spot) / 230., 2.));
  b = mix(b, sky, near * .55);
  float rim = (1. - smoothstep(0., 1.6, abs(d + .8))) * on;
  b += rim * mix(.12, .05, light) * (1. + near * 2.);

  // Quieter behind the headline and form so the words stay easy to read.
  vec2 m = (px - vec2(size.x * .5, size.y * .47)) / vec2(min(size.x * .52, 640.), size.y * .44);
  float hush = 1. - smoothstep(.45, 1.15, length(m));
  float a = fill * mix(1., .2, hush) * (1. - settle * .7);
  gl_FragColor = vec4(mix(c, b, clamp(a, 0., 1.)), 1.);
}`

export function WeekField() {
  const ref = useRef<HTMLCanvasElement>(null)
  const theme = useTheme()
  const redraw = useRef<(light: boolean) => void>(null)

  useEffect(() => {
    const canvas = ref.current!
    const gl = canvas.getContext('webgl', { antialias: false })
    if (!gl) return // the hero is still readable on the plain background
    const prog = gl.createProgram()!
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) return console.error(gl.getShaderInfoLog(s))
      gl.attachShader(prog, s)
    }
    gl.bindAttribLocation(prog, 0, 'p')
    gl.linkProgram(prog)
    gl.useProgram(prog)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    const at = (n: string) => gl.getUniformLocation(prog, n)
    const [uRes, uMouse, uLight, uDpr, uSpot, uSettle] = ['res', 'mouse', 'light', 'dpr', 'spot', 'settle'].map(at)

    const still = matchMedia('(prefers-reduced-motion: reduce)')
    const now = { x: 0, y: 0, sx: -999, sy: -999, settle: still.matches ? 0 : 1 }
    const target = { x: 0, y: 0, sx: -999, sy: -999 }
    const scale = () => Math.min(devicePixelRatio, 2)
    let light = 0
    let frame = 0
    const draw = () => {
      gl.uniform2f(uRes, canvas.width, canvas.height)
      gl.uniform2f(uMouse, now.x, now.y)
      gl.uniform1f(uLight, light)
      gl.uniform1f(uDpr, scale())
      gl.uniform2f(uSpot, now.sx, now.sy)
      gl.uniform1f(uSettle, now.settle)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    // Blocks slide into place on load. After that this only runs while catching up to the pointer, then goes idle.
    const tick = () => {
      now.x += (target.x - now.x) * 0.07
      now.y += (target.y - now.y) * 0.07
      now.sx += (target.sx - now.sx) * 0.14
      now.sy += (target.sy - now.sy) * 0.14
      now.settle = now.settle < 0.002 ? 0 : now.settle * 0.94
      draw()
      const left = Math.abs(target.x - now.x) + Math.abs(target.y - now.y) + (Math.abs(target.sx - now.sx) + Math.abs(target.sy - now.sy)) / 500 + now.settle
      frame = left > 0.001 ? requestAnimationFrame(tick) : 0
    }
    const move = (e: PointerEvent) => {
      if (still.matches || scrollY > innerHeight) return
      target.x = (e.clientX / innerWidth) * 2 - 1
      target.y = (e.clientY / innerHeight) * 2 - 1
      const r = canvas.getBoundingClientRect()
      target.sx = e.clientX - r.left
      target.sy = e.clientY - r.top
      if (now.sx < -900) (now.sx = target.sx), (now.sy = target.sy)
      if (!frame) frame = requestAnimationFrame(tick)
    }
    const size = new ResizeObserver(() => {
      const d = scale()
      canvas.width = Math.round(canvas.clientWidth * d)
      canvas.height = Math.round(canvas.clientHeight * d)
      gl.viewport(0, 0, canvas.width, canvas.height)
      draw()
    })
    redraw.current = (l) => { light = l ? 1 : 0; draw() }
    size.observe(canvas)
    if (now.settle) frame = requestAnimationFrame(tick)
    window.addEventListener('pointermove', move, { passive: true })
    return () => {
      window.removeEventListener('pointermove', move)
      cancelAnimationFrame(frame)
      size.disconnect()
      redraw.current = null
    }
  }, [])
  useEffect(() => { redraw.current?.(theme === 'light') }, [theme])

  return <div className="art" aria-hidden="true"><canvas ref={ref} /></div>
}
