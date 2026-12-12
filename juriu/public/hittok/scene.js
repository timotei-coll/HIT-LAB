// Scenele noi: tractorul, plaja, concertul, trotinetele si clasa. Aceeasi semnatura ca in clipuri.js.
import { TAU, box, city, ease, glow, lit, mix, neon, person, rnd, shade, vert } from './personaje.js'
import { dancePose } from './clipuri.js'

const SKY = {
  day: ['#2f86d6', '#8fd0f0', '#f7ecc9'], sunset: ['#33245f', '#d9547a', '#ffbd66'],
  night: ['#080b22', '#1d2458', '#51407f'], rain: ['#1f2a42', '#43566f', '#7c90a3'],
}
const dark = (c) => c.time === 'night' || c.time === 'rain'

function sky(g, c, t, horizon) {
  g.fillStyle = vert(g, 0, horizon, ...SKY[c.time]); g.fillRect(-60, -60, 480, horizon + 70)
  if (c.time === 'night') {
    g.fillStyle = '#fff'
    for (let i = 0; i < 50; i++) { g.globalAlpha = 0.3 + 0.6 * rnd(i * 3) * (0.6 + 0.4 * Math.sin(t * 2 + i)); g.fillRect(rnd(i) * 360, rnd(i * 7) * horizon * 0.7, 1.7, 1.7) }
    g.globalAlpha = 1
  }
  if (c.time !== 'rain') {
    const y = c.time === 'sunset' ? horizon - 34 : 190, col = c.time === 'night' ? '#fff1cf' : '#fff0a8'
    glow(g, 258, y, 120, c.time === 'night' ? '#8f9bff' : '#ffb84d', 0.5)
    g.fillStyle = col; g.beginPath(); g.arc(258, y, c.time === 'night' ? 20 : 31, 0, TAU); g.fill()
  }
  if (c.time !== 'night') {
    g.fillStyle = c.time === 'rain' ? 'rgba(38,48,68,.75)' : 'rgba(255,255,255,.5)'
    for (let i = 0; i < 4; i++) {
      const x = ((rnd(i * 5) * 460 + t * (4 + i)) % 480) - 60, y = 165 + rnd(i * 3) * 80
      g.beginPath(); g.ellipse(x, y, 42, 11, 0, 0, TAU); g.ellipse(x + 18, y - 9, 24, 13, 0, 0, TAU); g.ellipse(x - 14, y - 5, 19, 10, 0, 0, TAU); g.fill()
    }
  }
}
function rain(g, c, t) {
  if (c.time !== 'rain') return
  g.strokeStyle = 'rgba(205,225,255,.42)'; g.lineWidth = 1.5; g.lineCap = 'round'; g.beginPath()
  for (let i = 0; i < 80; i++) { const y = ((t * 620 + rnd(i) * 700) % 700) - 30, x = rnd(i * 7) * 400 - 20 - y * 0.06; g.moveTo(x, y); g.lineTo(x - 2, y + 17) }
  g.stroke()
}
const lightOf = (c, m, r) => ({ dark: dark(c) ? 0.24 - r.lift * 0.12 : 0.04, left: m.b, right: m.a, power: (dark(c) ? 0.14 : 0.07) + r.lift * 0.08, rim: r.on && m.a })
function actor(g, c, who, x, y, s, light, pose, extra) { // x, y = locul picioarelor
  g.save(); g.translate(x, y); g.scale(s, s)
  lit(g, light, (o) => { const e = person(o, c.cast[who], pose); extra?.(o, e) })
  g.restore()
}
const shadow = (g, x, y, w) => { g.fillStyle = 'rgba(8,5,25,.3)'; g.beginPath(); g.ellipse(x, y, w, w * 0.2, 0, 0, TAU); g.fill() }
const sing = (p, r, k = 0) => { p.mouth = 0.2 + r.pulse * 0.6; p.eyes = (Math.floor(r.count / 2) + k) % 3 === 0 ? 'shut' : 'open'; return p }
const stand = (r, more) => ({ hip: [Math.sin(r.count * Math.PI) * 1.5, -90], lh: [-10, 48], rh: [10, 48], lf: [-13, 0], rf: [13, 0], smile: 0.5, ...more })

export function tractor(g, c, t, r, m) {
  const z = 1.06 + r.flash * 0.05, go = t * 34 + (r.on ? r.since * 46 : 0)
  g.translate(180, 400); g.scale(z, z); g.translate(-180, -400)
  sky(g, c, t, 400)
  const green = dark(c) ? '#24503a' : c.time === 'sunset' ? '#6b7a35' : '#5fa548'
  for (const [k, y, h, s] of [[0, 400, 46, 0.12], [1, 420, 34, 0.3]]) { // dealuri
    g.fillStyle = shade(green, k ? -0.12 : -0.34); g.beginPath(); g.moveTo(-60, 660)
    for (let x = -60; x <= 420; x += 12) g.lineTo(x, y - h * (0.5 + 0.5 * Math.sin((x + go * s) * 0.017 + k * 2)))
    g.lineTo(420, 660); g.fill()
  }
  const bx = 400 - ((go * 0.3 + 120) % 560) // casa de la tara
  box(g, bx, 366, 62, 44, 2, dark(c) ? '#8d7c78' : '#f2e3c9'); g.fillStyle = '#a8452f'; g.beginPath(); g.moveTo(bx - 8, 368); g.lineTo(bx + 31, 336); g.lineTo(bx + 70, 368); g.fill(); box(g, bx + 12, 380, 14, 14, 1, '#ffd98a'); box(g, bx + 38, 380, 13, 30, 1, '#6b3c2a')
  g.fillStyle = vert(g, 440, 640, shade(green, -0.05), shade(green, -0.5)); g.fillRect(-60, 440, 480, 260)
  for (let i = 0; i < 26; i++) { // porumb
    const x = 410 - ((go * 0.75 + i * 18.5) % 481), y = 462 + (i % 3) * 5
    g.strokeStyle = shade(green, i % 2 ? 0.16 : -0.2); g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 34); g.moveTo(x, y - 12); g.quadraticCurveTo(x + 9, y - 25, x + 12, y - 19); g.moveTo(x, y - 18); g.quadraticCurveTo(x - 9, y - 31, x - 12, y - 24); g.stroke()
  }
  g.fillStyle = dark(c) ? '#4a3a35' : '#a87b50'; g.fillRect(-60, 506, 480, 46)
  for (let i = 0; i < 9; i++) box(g, 420 - ((go * 1.25 + i * 56) % 504), 518 + (i % 3) * 10, 20, 3, 1.5, 'rgba(50,28,18,.35)')
  // tractorul
  const hop = (r.on ? r.pulse * 9 : Math.abs(Math.sin(t * 13)) * 2), paint = c.paint
  g.save(); g.translate(-8, -hop)
  shadow(g, 172, 528 + hop, 132)
  for (let i = 0; i < 5; i++) { const k = (t * (r.on ? 1.1 : 0.6) + i / 5) % 1; g.fillStyle = `rgba(235,235,245,${0.4 * (1 - k)})`; g.beginPath(); g.arc(236 - k * 46, 338 - k * 62, 5 + k * 15, 0, TAU); g.fill() }
  box(g, 231, 342, 8, 66, 3, '#31333f')
  box(g, 88, 378, 12, 62, 5, '#22242e')
  actor(g, c, c.who[0], 128, 432, 1.32, lightOf(c, m, r), sing({
    hip: [0, 0], lean: Math.sin((r.count / 2) * Math.PI) * 0.07 * r.lift, lh: [26, 26], rh: r.on ? [20, -42 - r.pulse * 8] : [17, 22], tilt: Math.sin(r.count * Math.PI) * 0.1,
    turn: 0.6, smile: 1.3, shades: ease((r.since + 0.1) / 0.35),
  }, r))
  g.strokeStyle = '#22242e'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(186, 418); g.lineTo(172, 388); g.moveTo(158, 396); g.lineTo(185, 380); g.stroke()
  g.fillStyle = paint; g.beginPath(); g.roundRect(150, 402, 124, 62, [10, 22, 8, 8]); g.fill()
  box(g, 158, 412, 92, 5, 2, shade(paint, 0.35)); for (let i = 0; i < 4; i++) box(g, 212 + i * 11, 426, 5, 24, 2, shade(paint, -0.45))
  g.fillStyle = shade(paint, -0.15); g.beginPath(); g.moveTo(44, 470); g.arc(106, 470, 66, Math.PI, TAU); g.lineTo(160, 470); g.closePath(); g.fill()
  glow(g, 276, 424, r.on ? 62 : 34, '#ffe9a0', 0.8); box(g, 268, 417, 9, 15, 4, '#fff6cf')
  for (const [x, y, q] of [[106, 474, 56], [246, 496, 34]]) {
    g.fillStyle = '#1b1c25'; g.beginPath(); g.arc(x, y, q, 0, TAU); g.fill()
    g.save(); g.translate(x, y); g.rotate(go / q * 1.25); g.strokeStyle = '#343643'; g.lineWidth = q * 0.13
    for (let i = 0; i < 12; i++) { g.rotate(TAU / 12); g.beginPath(); g.moveTo(q * 0.84, 0); g.lineTo(q * 1.04, q * 0.1); g.stroke() }
    g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(0, 0, q * 0.52, 0, TAU); g.fill(); g.fillStyle = shade('#ffd23f', -0.4); for (let i = 0; i < 5; i++) { g.rotate(TAU / 5); g.beginPath(); g.arc(q * 0.32, 0, q * 0.08, 0, TAU); g.fill() } g.restore()
  }
  if (r.on) neon(g, m.b, 4, 0.5 + r.pulse * 0.5, () => { g.moveTo(152, 467); g.lineTo(212, 467) })
  g.restore()
  rain(g, c, t)
}

export function beach(g, c, t, r, m) {
  const z = mix(1.12, 1, r.lift) + r.flash * 0.04
  g.translate(180, 420); g.scale(z, z); g.translate(-180, -420)
  sky(g, c, t, 372)
  const sea = dark(c) ? '#1c3f63' : c.time === 'sunset' ? '#8a4a7d' : '#2a9ec0'
  g.fillStyle = vert(g, 368, 480, shade(sea, 0.18), shade(sea, -0.15)); g.fillRect(-60, 368, 480, 130)
  for (let i = 0; i < 46; i++) { const y = 374 + rnd(i * 3) * 86, near = (y - 368) / 90; g.globalAlpha = 0.25 + 0.4 * Math.abs(Math.sin(t * 1.6 + i)); box(g, 258 + (rnd(i) - 0.5) * (50 + near * 170) - 9, y, 8 + near * 20, 2, 1, i % 3 ? '#ffe9b8' : '#fff') } g.globalAlpha = 1
  const sand = dark(c) ? '#8b7a78' : '#f0cf94', wave = (x, k) => 470 + k * 9 + Math.sin(x * 0.024 + t * 1.2 + k) * 6 + Math.sin(t * 0.9) * 6
  for (const [k, col] of [[0, 'rgba(255,255,255,.85)'], [1, shade(sand, -0.16)], [2, sand]]) { g.fillStyle = col; g.beginPath(); g.moveTo(-60, 720); for (let x = -60; x <= 420; x += 12) g.lineTo(x, wave(x, k)); g.lineTo(420, 720); g.fill() }
  // palmierul
  const w = Math.sin(t * 1.1) * 5, top = [62 + w, 262]
  g.strokeStyle = dark(c) ? '#4b3a3a' : '#9a6b43'; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.moveTo(20, 520); g.quadraticCurveTo(24, 370, ...top); g.stroke()
  g.lineWidth = 9
  for (let i = 0; i < 7; i++) { const a = Math.PI * (0.95 + i * 0.185), x = top[0] + Math.cos(a) * 72, y = top[1] + Math.sin(a) * 34 + 26; g.strokeStyle = shade(dark(c) ? '#1f5a48' : '#2fa05f', i % 2 ? 0.1 : -0.15); g.beginPath(); g.moveTo(...top); g.quadraticCurveTo(top[0] + Math.cos(a) * 46, top[1] + Math.sin(a) * 48 - 6, x, y); g.stroke() }
  const L = lightOf(c, m, r)
  if (m.calm) { // singur(a), cu umbrela daca ploua
    const s = Math.sin(t * 1.3) * 2, wet = c.time === 'rain'
    shadow(g, 178, 548, 46)
    actor(g, c, c.who[0], 178, 546, 1.4, L, stand(r, { hip: [s, -90], rh: wet ? [2, 4] : r.on ? [38, -20 + s] : [10, 48], lh: r.on && !wet ? [-38, -20 - s] : [-10, 48], tilt: mix(0.2, -0.16, r.lift), turn: mix(-0.6, 0.5, r.lift), eyes: r.on ? 'shut' : 'open', brow: -0.8 * (1 - r.lift), smile: mix(-0.5, 0.9, r.lift), swing: 0.6 + s * 0.2 }), wet ? (o, e) => {
      const [x, y] = e.R; o.strokeStyle = '#2a2d3d'; o.lineWidth = 3; o.beginPath(); o.moveTo(x, y + 12); o.lineTo(x, y - 88); o.stroke()
      o.fillStyle = c.paint; o.beginPath(); o.arc(x, y - 62, 56, Math.PI, TAU); for (let i = 3; i >= 0; i--) o.quadraticCurveTo(x - 42 + i * 28, y - 74, x - 56 + i * 28, y - 62); o.fill()
    } : null)
  } else {
    c.who.slice(0, 2).forEach((who, i) => {
      const x = 120 + i * 108
      shadow(g, x, 546, 42)
      actor(g, c, who, x, 544, 1.28, L, r.on ? sing(dancePose(0, 0, { ...r, count: r.count + i * 4 }, c.seed), r, i) : stand(r, { turn: i ? -0.8 : 0.8, tilt: i ? -0.1 : 0.1, smile: 1.1 }))
    })
    const k = r.on ? Math.abs(((r.count / 2) % 2) - 1) : 0.5, bx = 120 + k * 108, by = r.on ? 270 - Math.sin(k * Math.PI) * 60 : 534 // mingea
    g.save(); g.translate(bx + (r.on ? 0 : 0), by); g.rotate(t * 3 * r.lift); for (let i = 0; i < 6; i++) { g.fillStyle = [c.paint, '#fff', m.b][i % 3]; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 17, (i / 6) * TAU, ((i + 1) / 6) * TAU); g.fill() } g.restore()
  }
  rain(g, c, t)
}

export function concert(g, c, t, r, m) {
  const z = mix(1.22, 1, r.lift) + r.flash * 0.06, E = r.lift
  g.translate(180, 380); g.scale(z, z); g.translate(-180, -380)
  g.fillStyle = vert(g, 0, 640, '#07060f', shade(m.sky[1], -0.35)); g.fillRect(-60, -60, 480, 760)
  box(g, 26, 172, 308, 196, 6, '#0d0f22') // ecranul din spate
  for (let i = 0; i < 18; i++) { const h = 12 + E * 130 * (0.25 + 0.75 * Math.abs(Math.sin(i * 1.7 + Math.floor(r.count) * 2.1))) * (0.45 + r.pulse * 0.55); g.globalAlpha = 0.35 + E * 0.5; box(g, 36 + i * 16.2, 360 - h, 11, h, 2, i % 2 ? m.a : m.b) } g.globalAlpha = 1
  for (const y of [150]) { g.strokeStyle = '#3a3d58'; g.lineWidth = 3; g.strokeRect(-30, y, 420, 16); g.beginPath(); for (let x = -30; x < 390; x += 16) { g.moveTo(x, y); g.lineTo(x + 8, y + 16); g.lineTo(x + 16, y) } g.stroke() }
  g.save(); g.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 7; i++) {
    const only = i === 3, a = r.on ? Math.sin(t * 1.5 + i * 1.3) * 0.55 : 0, col = only ? '#fff0d0' : i % 2 ? m.a : m.b
    g.globalAlpha = only ? 0.22 : E * (0.12 + r.pulse * 0.2); g.save(); g.translate(only ? 180 : 30 + i * 50, 166); g.rotate(only ? 0 : a); g.fillStyle = vert(g, 0, 420, col, col + '00'); g.beginPath(); g.moveTo(-4, 0); g.lineTo(4, 0); g.lineTo(54, 420); g.lineTo(-54, 420); g.fill(); g.restore()
  }
  g.restore()
  g.fillStyle = vert(g, 440, 500, '#2b2d4d', '#10111f'); g.fillRect(-60, 440, 480, 120); box(g, -60, 438, 480, 4, 0, r.on ? m.a : '#4b4f7a')
  for (const x of [6, 310]) { box(g, x, 356, 46, 84, 4, '#15162a'); for (const y of [378, 414]) { g.fillStyle = '#33365c'; g.beginPath(); g.arc(x + 23, y, 14 * (1 + E * r.pulse * 0.12), 0, TAU); g.fill() } }
  const s = Math.sin((r.count / 2) * Math.PI), jump = r.on && !m.calm ? Math.abs(Math.sin(r.phase * Math.PI)) * 12 : 0
  shadow(g, 176, 452, 38)
  actor(g, c, c.who[0], 176, 448, 1.28, { dark: 0.08, left: m.b, right: m.a, power: 0.1 + E * 0.16, rim: m.a }, {
    hip: [s * 3, -90 - jump], lean: s * 0.08, rh: [-8, 2], lh: r.on ? [-24, -44 - r.pulse * 6] : [-11, 47], lf: [-16, -jump], rf: [16, -jump], tilt: s * 0.12 - 0.05, swing: s,
    mouth: r.on ? 0.3 + 0.7 * Math.abs(Math.sin(r.count * Math.PI * 0.75)) : 0.25 + r.pulse * 0.2, eyes: !r.on || (r.n + 8) % 4 < 2 ? 'shut' : 'open', brow: -0.6,
  }, (o, e) => { o.save(); o.translate(...e.R); o.rotate(-0.5); box(o, -2.6, -8, 5.2, 20, 2, '#1b1c28'); o.fillStyle = '#b9bccb'; o.beginPath(); o.arc(0, -11, 5.4, 0, TAU); o.fill(); o.restore() })
  for (let row = 0; row < 2; row++) for (let i = 0; i < 9; i++) { // publicul
    const x = -8 + i * 46 + row * 22 + rnd(i + row * 9) * 10, up = r.on ? Math.abs(Math.sin(r.phase * Math.PI + i * 0.4)) * (m.calm ? 3 : 12) : 0, y = 520 + row * 46 - up, wave = m.calm ? Math.sin(r.count * Math.PI / 2 + i * 0.2) * 10 : 0
    g.strokeStyle = g.fillStyle = row ? '#080812' : '#12132a'; g.lineWidth = 9; g.lineCap = 'round'
    g.beginPath(); g.arc(x, y, 15, 0, TAU); g.fill(); g.beginPath(); g.roundRect(x - 23, y + 13, 46, 150, 18); g.fill()
    if (r.on && (i + row) % 2 === 0) { g.beginPath(); g.moveTo(x - 17, y + 24); g.lineTo(x - 22 + wave, y - 30); g.moveTo(x + 17, y + 24); g.lineTo(x + 22 + wave, y - 34); g.stroke(); if (i % 4 === 0) { box(g, x + 16 + wave, y - 54, 12, 20, 2, '#dff0ff'); glow(g, x + 22 + wave, y - 44, 26, '#bfe0ff', 0.6) } }
  }
}

export function street(g, c, t, r, m) {
  const z = 1.05 + r.flash * 0.05, go = t * 70 + (r.on ? r.since * 70 : 0), L = lightOf(c, m, r)
  g.translate(180, 420); g.scale(z, z); g.translate(-180, -420)
  sky(g, c, t, 440)
  const far = dark(c) ? '#151a3d' : c.time === 'sunset' ? '#70406f' : '#8fb4c9'
  city(g, go * 0.12, 462, 11, 0.8, far, ['#ffe2a6', m.b], dark(c) ? 0.8 : 0.2); city(g, go * 0.3, 476, 47, 1.05, shade(far, -0.3), ['#ffd27d', m.a], dark(c) ? 0.9 : 0.2)
  box(g, -60, 470, 480, 26, 0, dark(c) ? '#343754' : '#b9b4b0'); g.fillStyle = vert(g, 494, 640, dark(c) ? '#1d1f35' : '#5b5d6e', '#15162a'); g.fillRect(-60, 494, 480, 200)
  for (let i = 0; i < 6; i++) box(g, 420 - ((go * 1.3 + i * 92) % 552), 556, 48, 5, 2, '#ffe08a')
  for (let i = 0; i < 3; i++) { const x = 440 - ((go * 0.8 + i * 190) % 570); box(g, x, 306, 5, 178, 2, '#2a2c44'); box(g, x - 25, 303, 30, 6, 3, '#2a2c44'); if (c.time !== 'day') { glow(g, x - 20, 314, 60, '#ffc66b', 0.65); box(g, x - 26, 309, 12, 4, 2, '#fff0c9') } }
  if (r.on) { g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const x = 420 - ((go * (2 + rnd(i)) + i * 80) % 620); g.globalAlpha = 0.35 + r.pulse * 0.3; g.strokeStyle = i % 2 ? m.a : m.b; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, 350 + rnd(i * 4) * 190); g.lineTo(x + 70, 350 + rnd(i * 4) * 190); g.stroke() } g.restore() }
  c.who.slice(0, 2).forEach((who, i) => {
    const x = 94 + i * 118, y = 528 + i * 12, b = Math.abs(Math.sin(t * 9 + i)) * 1.5, flip = r.on && Math.floor(r.count / 4) % 2 === i, s = Math.sin((r.count / 2) * Math.PI + i)
    g.save(); g.translate(x, y - b); if (flip) { g.translate(-30, 0); g.rotate(-0.13 - r.pulse * 0.05); g.translate(30, 0) }
    shadow(g, 5, 16 + b, 58)
    actor(g, c, who, -2, -8, 1.16, L, { hip: [0, -88], lean: 0.05 + s * 0.03, rh: [18, 25], lh: r.on && i === Math.floor(r.count / 2) % 2 ? [-20, -44] : [44, 29], lf: [-13, 0], rf: [9, 0], turn: i ? -0.7 : 0.7, tilt: s * 0.1, smile: 1.2, mouth: r.on ? 0.3 + r.pulse * 0.5 : i === 0 && Math.sin(t * 8) > 0 ? 0.3 : 0, eyes: 'open', swing: 1.4, shades: who === c.who[0] && c.seed % 2 ? 1 : 0 })
    g.strokeStyle = c.paint; g.lineCap = 'round'; g.lineWidth = 8; g.beginPath(); g.moveTo(-34, 0); g.lineTo(34, 0); g.lineTo(48, -14); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(52, 4); g.lineTo(38, -126); g.stroke()
    g.strokeStyle = '#1a1b28'; g.lineWidth = 7; g.beginPath(); g.moveTo(26, -124); g.lineTo(50, -130); g.stroke(); glow(g, 46, -104, 40, '#fff0b8', 0.6)
    for (const wx of [-42, 54]) { g.fillStyle = '#14151f'; g.beginPath(); g.arc(wx, 5, 12, 0, TAU); g.fill(); g.fillStyle = '#b9bccb'; g.beginPath(); g.arc(wx, 5, 4.5, 0, TAU); g.fill() }
    g.restore()
  })
  rain(g, c, t)
}

export function school(g, c, t, r, m) {
  const E = r.lift, z = mix(1.2, 1, E) + r.flash * 0.05
  g.translate(180, 430); g.scale(z, z); g.translate(-180, -430)
  g.fillStyle = vert(g, 0, 480, mix(0, 1, E) > 0.5 ? shade(m.sky[1], 0.05) : '#a9c4bd', E > 0.5 ? shade(m.sky[1], 0.25) : '#dfe6d3'); g.fillRect(-60, -60, 480, 560)
  g.fillStyle = vert(g, 478, 660, '#b98b5e', '#6b4a38'); g.fillRect(-60, 478, 480, 220)
  box(g, 26, 172, 308, 148, 5, '#9a6b43'); box(g, 34, 180, 292, 132, 2, '#24513f')
  g.fillStyle = g.strokeStyle = 'rgba(240,250,240,.85)'; g.font = '600 17px "Segoe Print", "Comic Sans MS", cursive'; g.textAlign = 'left'
  g.fillText('x² + 5x + 6 = 0', 50, 212); g.fillText('Δ = b² − 4ac', 50, 242); g.fillText('Test mâine!', 50, 284)
  g.lineWidth = 2; g.beginPath(); g.moveTo(222, 290); g.lineTo(310, 290); g.moveTo(232, 300); g.lineTo(232, 204); for (let x = 0; x <= 64; x += 4) g.lineTo(236 + x, 282 - ((x - 32) / 32) ** 2 * -62 - 62 + 0); g.stroke()
  g.fillStyle = '#fff'; g.beginPath(); g.arc(180, 148, 15, 0, TAU); g.fill(); g.strokeStyle = '#333'; g.lineWidth = 2; g.beginPath(); g.moveTo(180, 148); g.lineTo(180 + Math.sin(t) * 9, 148 - Math.cos(t) * 9); g.moveTo(180, 148); g.lineTo(186, 148); g.stroke()
  glow(g, 60, 200, 220, m.b, E * (0.2 + r.pulse * 0.25)); glow(g, 300, 230, 220, m.a, E * (0.2 + r.pulse * 0.25))
  const L = { dark: E * 0.08, left: m.b, right: m.a, power: E * 0.16, rim: r.on && m.a }
  const desk = (x, y, w) => { box(g, x - w / 2 + 8, y + 8, 7, 90, 2, '#4a4e5e'); box(g, x + w / 2 - 15, y + 8, 7, 90, 2, '#4a4e5e'); box(g, x - w / 2, y, w, 13, 4, '#d8a86c'); box(g, x - w / 2, y + 10, w, 5, 2, '#a97a47') }
  ;[1, 2].forEach((k) => { const x = k === 1 ? 54 : 296, s = Math.sin(r.count * Math.PI + k); actor(g, c, c.who[k % c.who.length], x, 470 - (r.on ? Math.abs(s) * 5 : 0), 1, L, r.on ? { hip: [0, 0], lh: [-14, -44], rh: [14, -44], mouth: 0.3 + r.pulse * 0.6, turn: k === 1 ? 0.7 : -0.7, tilt: s * 0.1 } : { hip: [0, 6], lh: [14, 44], rh: [-14, 44], turn: 0, smile: 0, tilt: 0.05 }); desk(x, 462, 92) })
  if (!r.on) { // adoarme in banca
    actor(g, c, c.who[0], 174, 538, 1.42, L, { hip: [0, 0], lean: 0.05, lh: [34, 30], rh: [2, -14], tilt: 0.3 + Math.sin(t * 1.6) * 0.06, eyes: c.hit - t < 0.4 ? 'open' : 'shut', smile: -0.2, brow: 0.3 }); desk(174, 510, 168)
    g.fillStyle = '#2b3a52'; g.font = '700 20px Inter, system-ui, sans-serif'; for (let i = 0; i < 3; i++) { const k = (t * 0.5 + i / 3) % 1; g.globalAlpha = Math.sin(k * Math.PI); g.fillText('z', 226 + k * 30, 402 - k * 56) } g.globalAlpha = 1
  } else {
    desk(174, 510, 168)
    actor(g, c, c.who[0], 174, 503, 1.28, L, sing(dancePose(0, 0, r, c.seed), r))
    for (let i = 0; i < 12; i++) { const k = r.since * (0.5 + rnd(i) * 0.4), x = 180 + (rnd(i * 3) - 0.5) * 420 * Math.min(1, k * 1.4), y = 500 - k * 420 + k * k * 260; if (y > 660) continue; g.save(); g.translate(x, y); g.rotate(t * 2 + i); box(g, -9, -12, 18, 24, 1, '#fdfdf6'); for (let l = 0; l < 4; l++) box(g, -6, -8 + l * 5, 12, 1.2, 0, '#9db3d8'); g.restore() } // foile zboara
  }
}
