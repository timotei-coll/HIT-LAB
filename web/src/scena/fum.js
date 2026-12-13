// Fum care curge dupa mouse: o simulare mica de fluid pe placa video (metoda „Stable Fluids”, Jos Stam, 1999).
//   const smoke = createSmoke(canvas); smoke.on(true); smoke.puff(x, y, dx, dy); smoke.destroy()   // x, y intre 0 si 1
const VERT = `#version 300 es
in vec2 p; out vec2 uv; void main() { uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`
const HEAD = '#version 300 es\nprecision highp float; precision highp sampler2D; in vec2 uv; out vec4 o; uniform sampler2D a, b; uniform vec2 px; uniform float dt, k, ratio; uniform vec4 spot; uniform vec3 ink;\n'
const PROGRAMS = {
  splat: 'void main() { vec2 d = uv - spot.xy; d.x *= ratio; o = texture(a, uv) + vec4(ink, 0.) * exp(-dot(d, d) / spot.z); }',
  move: 'void main() { o = texture(b, uv - dt * texture(a, uv).xy * vec2(1. / ratio, 1.)) / (1. + k * dt); }', // a = viteza, b = ce este dus de curent
  curl: 'void main() { float l = texture(a, uv - vec2(px.x, 0)).y, r = texture(a, uv + vec2(px.x, 0)).y, d = texture(a, uv - vec2(0, px.y)).x, u = texture(a, uv + vec2(0, px.y)).x; o = vec4(r - l - u + d); }',
  swirl: `void main() { float l = abs(texture(b, uv - vec2(px.x, 0)).x), r = abs(texture(b, uv + vec2(px.x, 0)).x), d = abs(texture(b, uv - vec2(0, px.y)).x), u = abs(texture(b, uv + vec2(0, px.y)).x), c = texture(b, uv).x;
    vec2 f = vec2(u - d, l - r); f = f / (length(f) + 1e-4) * c * k; o = vec4(clamp(texture(a, uv).xy + f * dt, -4., 4.), 0., 1.); }`,
  spread: 'void main() { float l = texture(a, uv - vec2(px.x, 0)).x, r = texture(a, uv + vec2(px.x, 0)).x, d = texture(a, uv - vec2(0, px.y)).y, u = texture(a, uv + vec2(0, px.y)).y; o = vec4(.5 * (r - l + u - d)); }',
  press: 'void main() { o = vec4((texture(a, uv - vec2(px.x, 0)).x + texture(a, uv + vec2(px.x, 0)).x + texture(a, uv - vec2(0, px.y)).x + texture(a, uv + vec2(0, px.y)).x - texture(b, uv).x) * .25); }',
  settle: 'void main() { vec2 g = vec2(texture(b, uv + vec2(px.x, 0)).x - texture(b, uv - vec2(px.x, 0)).x, texture(b, uv + vec2(0, px.y)).x - texture(b, uv - vec2(0, px.y)).x); o = vec4(texture(a, uv).xy - .5 * g, 0., 1.); }',
  show: `void main() { vec3 c = texture(a, uv).rgb; float l = length(texture(a, uv - vec2(px.x, 0)).rgb), r = length(texture(a, uv + vec2(px.x, 0)).rgb), d = length(texture(a, uv - vec2(0, px.y)).rgb), u = length(texture(a, uv + vec2(0, px.y)).rgb);
    vec3 n = normalize(vec3(l - r, d - u, .16)); c *= .62 + .7 * max(dot(n, normalize(vec3(-.5, .7, .6))), 0.); c = 1. - exp(-c * 1.25); // fumul are volum, nu e o pata plata
    float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.98, 78.23))) * 43758.5) - .5; o = vec4(c + grain * .012 * step(.004, max(c.r, c.b)), clamp(max(c.r, max(c.g, c.b)), 0., 1.)); }`,
}
const INKS = [[0.10, 0.30, 0.95], [0.16, 0.46, 1], [0.34, 0.22, 0.95], [0.08, 0.52, 0.9]] // albastrul din intrare si vecinii lui

export function createSmoke(canvas) {
  const g = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false })
  if (!g || !g.getExtension('EXT_color_buffer_float')) return { on() {}, stop() {}, puff() {}, destroy() {} } // fara placa potrivita, pagina merge la fel, fara fum
  g.getExtension('OES_texture_float_linear')
  const shader = (type, text) => { const s = g.createShader(type); g.shaderSource(s, text); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s)); return s }
  const vert = shader(g.VERTEX_SHADER, VERT), programs = {}
  for (const [name, text] of Object.entries(PROGRAMS)) {
    const p = g.createProgram()
    g.attachShader(p, vert); g.attachShader(p, shader(g.FRAGMENT_SHADER, HEAD + text)); g.bindAttribLocation(p, 0, 'p'); g.linkProgram(p)
    programs[name] = { p, at: new Proxy({}, { get: (t, u) => (t[u] ??= g.getUniformLocation(p, u)) }) }
  }
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0)

  const target = (w, h) => {
    const t = g.createTexture(), f = g.createFramebuffer()
    g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, w, h, 0, g.RGBA, g.HALF_FLOAT, null)
    for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v)
    g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT)
    return { t, f, w, h }
  }
  const pair = (w, h) => ({ now: target(w, h), next: target(w, h), swap() { [this.now, this.next] = [this.next, this.now] } })
  let ratio = 1, speed, color, pressure, curl, div
  function fit() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1
    if (speed && canvas.width === Math.round(w * 0.6) && canvas.height === Math.round(h * 0.6)) return
    for (const t of [speed, color, pressure].flatMap((p) => (p ? [p.now, p.next] : [])).concat([curl, div].filter(Boolean))) { g.deleteTexture(t.t); g.deleteFramebuffer(t.f) }
    ratio = w / h; canvas.width = Math.round(w * 0.6); canvas.height = Math.round(h * 0.6) // fumul e moale oricum
    const s = (n) => [Math.round(n * Math.max(1, ratio)), Math.round(n * Math.max(1, 1 / ratio))]
    speed = pair(...s(144)); pressure = pair(...s(144)); color = pair(...s(448)); curl = target(...s(144)); div = target(...s(144))
  }

  function run(name, out, a, b, set = {}) {
    const { p, at } = programs[name]
    g.useProgram(p); g.bindFramebuffer(g.FRAMEBUFFER, out?.f ?? null); g.viewport(0, 0, out?.w ?? canvas.width, out?.h ?? canvas.height)
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, a.t); g.uniform1i(at.a, 0)
    if (b) { g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, b.t); g.uniform1i(at.b, 1) }
    g.uniform2f(at.px, 1 / a.w, 1 / a.h); g.uniform1f(at.ratio, ratio); g.uniform1f(at.dt, set.dt ?? 0); g.uniform1f(at.k, set.k ?? 0)
    if (set.spot) { g.uniform4f(at.spot, ...set.spot, 0); g.uniform3f(at.ink, ...set.ink) }
    g.drawArrays(g.TRIANGLES, 0, 3)
  }

  function puff(x, y, dx, dy, strength = 1, ink = null) {
    const i = performance.now() / 2600, c = INKS[Math.floor(i) % INKS.length], d = INKS[(Math.floor(i) + 1) % INKS.length], f = i % 1
    const dye = (ink ?? c.map((v, n) => v + (d[n] - v) * f)).map((v) => v * 0.095 * strength)
    run('splat', speed.next, speed.now, null, { spot: [x, y, 0.0011], ink: [dx * ratio, dy, 0] }); speed.swap()
    run('splat', color.next, color.now, null, { spot: [x, y, 0.0016], ink: dye }); color.swap()
  }

  let active = false, frame = 0, last = 0, rest = 0, pointer = null
  function draw(now) {
    const dt = Math.min(0.022, (now - last) / 1000 || 0.016)
    last = now
    if (!active && (rest += dt) > 4) { frame = 0; return } // s-a risipit, nu mai consuma nimic
    frame = requestAnimationFrame(draw)
    if (active) { // o adiere, ca ecranul sa nu fie mort inainte sa misti mouse-ul
      const t = now / 1000, x = 0.5 + Math.sin(t * 0.31) * 0.36, y = 0.42 + Math.sin(t * 0.47 + 1) * 0.26
      puff(x, y, Math.cos(t * 0.31) * 0.05, Math.cos(t * 0.47 + 1) * 0.05, 0.1)
      if (pointer?.moved) {
        const { x: px, y: py, dx, dy } = pointer, long = Math.hypot(dx * ratio, dy), n = Math.min(8, 1 + Math.floor(long / 0.018))
        for (let i = 1; i <= n; i++) puff(px - dx * (1 - i / n), py - dy * (1 - i / n), dx / dt * 0.34, dy / dt * 0.34, Math.min(1, 0.25 + long * 16) / Math.sqrt(n))
        pointer.moved = false; pointer.dx = pointer.dy = 0
      }
    }
    run('curl', curl, speed.now); run('swirl', speed.next, speed.now, curl, { dt, k: 5 }); speed.swap()
    run('spread', div, speed.now)
    for (let i = 0; i < 14; i++) { run('press', pressure.next, pressure.now, div); pressure.swap() }
    run('settle', speed.next, speed.now, pressure.now); speed.swap()
    run('move', speed.next, speed.now, speed.now, { dt, k: 0.5 }); speed.swap()
    run('move', color.next, speed.now, color.now, { dt, k: active ? 0.8 : 2.4 }); color.swap()
    run('show', null, color.now)
  }
  const move = (e) => {
    const x = e.clientX / innerWidth, y = 1 - e.clientY / innerHeight
    if (pointer) { pointer.dx += x - pointer.x; pointer.dy += y - pointer.y } else pointer = { dx: 0, dy: 0 }
    Object.assign(pointer, { x, y, moved: true })
  }
  addEventListener('pointermove', move); addEventListener('resize', fit); fit()
  return {
    on(v) { active = v; rest = 0; if (pointer) pointer.dx = pointer.dy = 0; if (v && !frame) { last = performance.now(); frame = requestAnimationFrame(draw) } },
    stop() { active = false; cancelAnimationFrame(frame); frame = 0 },
    puff,
    destroy() { cancelAnimationFrame(frame); removeEventListener('pointermove', move); removeEventListener('resize', fit); g.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}
