// Cele 3 clipuri de pe "HitTok", desenate din cod pe refrenul piesei.
//   const clips = makeClips(analysis)            // analysis = raspunsul de la POST /api/analyze
//   drawClip(ctx, latime, inaltime, clips[0], t) // t = secunde de la inceputul clipului
// Sunetul: piesa, de la clip.start la clip.end. Acelasi t da mereu aceeasi imagine.
import { TAU, CAST, box, city, clamp, ease, glow, lit, mix, neon, person, pop, rnd, shade, taper, vert } from './personaje.js'
import { beach, concert, school, street, tractor } from './scene.js'

const W = 360, H = 640, LEN = 15

// ---------------------------------------------------------------- alegerea clipurilor

const MOOD = {
  party: { calm: false, a: '#ff3d9a', b: '#27d3ff', sky: ['#1a0b3d', '#5a1a6e'] },
  happy: { calm: false, a: '#ff9d2e', b: '#3fe0c5', sky: ['#2b1250', '#e0567a'] },
  aggressive: { calm: false, a: '#ff3b30', b: '#8b5cff', sky: ['#12060f', '#4d0f2a'] },
  sad: { calm: true, a: '#5b8cff', b: '#b48cff', sky: ['#070d24', '#27306b'] },
  romantic: { calm: true, a: '#ff6f91', b: '#ffb36b', sky: ['#1b0f33', '#7a2f5c'] },
  calm: { calm: true, a: '#4fd1c5', b: '#8fb8ff', sky: ['#07182a', '#1f5568'] },
}

// Fara Gemini: scena si textele se aleg dupa starea, genul si "amprenta" piesei. [pana la refren, dupa refren]
const UP = { party: 1, happy: 1, aggressive: 1 }
const TEXT = {
  room: { up: [['stai să intre refrenul…', 'acum tu, cu prietena ta'], ['mama: ce faci acolo?', 'eu:']], calm: [['cu cine ai dansa pe asta?', 'trimite-i-o'], ['încă un dans și plec', 'n-am mai plecat']] },
  concert: { up: [['în capul meu, sub duș:', 'București, vă aud?'], ['când pornește piesa mea', 'nimeni nu mă oprește']], calm: [['dacă aș cânta-o live…', 'toată sala cu telefoanele sus'], ['o cânt pentru o singură persoană', 'și știe ea cine e']] },
  beach: { up: [['vara asta, în sfârșit:', 'nu mai plecăm acasă'], ['POV: ai luat liber luni', 'și marți. și miercuri.']], calm: [['POV: marea, fără tine', 'tot a ta e melodia'], ['am venit să uit', 'și a început refrenul']] },
  terrace: { up: [['POV: ai zis că stai doar o oră', 'e 3 dimineața'], ['POV: toți ai tăi, aceeași seară', 'pe asta o ții minte']] },
  bus: { calm: [['POV: ai zis că nu-i mai scrii', 'și a început refrenul'], ['POV: ultimul autobuz spre casă', 'mai stau o stație']] },
  street: { up: [['noi, după primul salariu:', 'orașul e al nostru'], ['10 minute până acasă', 'am ocolit tot orașul']], calm: [['hai să ne plimbăm un pic', 'am făcut tot orașul'], ['nu zicem nimic', 'zice piesa tot']] },
  car: { up: [['eu: nu-mi place piesa asta', 'tot eu, la refren:']], calm: [['eu: nu mai ascult piese triste', 'tot eu, la refren:']] },
  tractor: { up: [['când ai doar un tractor', 'dar te simți în Ferrari'], ['tata: du-te și ară', 'eu, la primul rând:']], calm: [['tata: de ce durează atât?', 'eu, pe câmp, cu refrenul:']] },
  class: { up: [['profa: cine vine la tablă?', 'eu, când aud refrenul:'], ['ora 8, matematică', 'ora 8 și un refren']], calm: [['profa: la ce te gândești?', 'la nimic. la refren.']] },
}
const SLOTS = { dance: ['room', 'concert', 'beach'], story: ['terrace', 'bus', 'street', 'beach', 'concert'], joke: ['car', 'tractor', 'class'] }
const TIMES = ['day', 'sunset', 'night', 'rain'], PAINT = ['#e0392f', '#2f7de0', '#f08a24', '#23a267', '#a04be0']
const TOPS = ['#f4f1ff', '#2f8d78', '#ffb02e', '#6a5cff', '#ff6b6b', '#38b6d8', '#f277b0', '#9ccf4f'], PANTS = ['#4a5ca8', '#2c3050', '#643a80', '#3d5a52', '#7a4a3a']

export function makeClips(song) {
  const energy = song.energy || [], duration = song.duration || energy.length || 60
  let chorus = song.chorus?.start
  if (chorus == null) { // piesa fara refren: cele mai pline 12 secunde
    let best = -1
    for (let i = 3; i + 12 <= energy.length; i++) {
      const e = energy.slice(i, i + 12).reduce((s, x) => s + x, 0)
      if (e > best) { best = e; chorus = i }
    }
    chorus ??= 0
  }
  const start = clamp(chorus - 3, 0, Math.max(0, duration - LEN)), end = Math.min(duration, start + LEN), hit = chorus - start
  let beats = (song.beats || []).filter((b) => b > start - 2 && b < end + 2).map((b) => b - start)
  if (beats.length < 4) {
    const gap = 60 / (song.bpm || 100)
    beats = Array.from({ length: 80 }, (_, i) => hit + (i - 20) * gap)
  }
  const mood = MOOD[song.mood] ? song.mood : 'happy', side = UP[mood] ? 'up' : 'calm', used = new Set()
  const print = Math.round(duration * 100 + (song.bpm || 0) * 37 + energy.reduce((s, x, i) => s + x * (i % 7), 0) * 10) // aceeasi piesa, aceleasi clipuri
  return ['dance', 'story', 'joke'].map((kind, k) => {
    const idea = song.clips?.[k], any = (list, n) => list[Math.floor(rnd(print * 0.013 + k * 17 + n) * list.length)]
    let scene = TEXT[idea?.scene] ? idea.scene : null
    if (!scene) {
      const free = SLOTS[kind].filter((s) => TEXT[s][side] && !used.has(s))
      scene = kind === 'joke' && ['manele', 'populara'].includes(song.genre) ? 'tractor' : any(free, 1)
    }
    used.add(scene)
    const names = Object.keys(CAST).sort((a, b) => rnd(print + k + a.length * 7 + a.charCodeAt(0)) - rnd(print + k + b.length * 7 + b.charCodeAt(0)))
    const cast = Object.fromEntries(names.map((n, i) => [n, { ...CAST[n], top: any(TOPS.slice(i * 2, i * 2 + 2), 3 + i), pants: any(PANTS, 7 + i) }]))
    return {
      start, end, hit, beats, mood, kind, scene, cast, who: names, generated: true, seed: Math.floor(rnd(print + k * 5) * 8), paint: any(PAINT, 11),
      time: TIMES.includes(idea?.time) ? idea.time : mood === 'sad' ? any(['rain', 'night', 'sunset'], 12) : any(['day', 'sunset', 'night'], 12),
      text: idea ? [idea.before, idea.after] : any(TEXT[scene][side] || Object.values(TEXT[scene])[0], 13), tag: idea?.post, comments: idea?.comments,
    }
  })
}

// ---------------------------------------------------------------- ritmul

function rhythm(c, t) {
  let i = -1, first = 0
  while (i + 1 < c.beats.length && c.beats[i + 1] <= t) i++
  while (first < c.beats.length && c.beats[first] < c.hit - 0.2) first++
  const a = c.beats[i] ?? t - 0.3, b = c.beats[i + 1] ?? a + 0.6, phase = clamp((t - a) / Math.max(0.2, b - a))
  const on = t >= c.hit, since = t - c.hit
  return {
    n: i - first, phase, count: i - first + phase, // batai de la inceputul refrenului
    pulse: Math.exp(-phase * 3.2), // 1 pe bataie, apoi scade
    on, since, flash: on && c.hit > 0.3 ? Math.exp(-since * 3.5) : 0, lift: c.hit > 0.3 ? ease((since + 0.12) / 0.5) : 1,
  }
}

// ---------------------------------------------------------------- 1. dansul

// cate o pozitie pe bataie: [sold x, sold y, inclinare, mana st, mana dr, picior st, picior dr, cap]
const MOVES = [
  [-12, 6, -0.12, [-34, 22], [12, -44], [-30, 0], [14, 0], 0.16],
  [10, 8, 0.12, [-12, -44], [34, 22], [-14, 0], [30, 0], -0.16],
  [-14, 4, -0.1, [-46, -20], [-24, 14], [-34, 0], [8, 0], -0.1],
  [14, 4, 0.1, [24, 14], [46, -20], [-8, 0], [34, 0], 0.1],
  [0, 15, 0, [-6, 30], [6, 30], [-27, 0], [27, 0], 0.05],
  [0, -3, 0, [-24, -48], [24, -48], [-15, 0], [15, 0], 0],
  [-9, 8, 0.14, [-40, 4], [-4, -42], [-24, 0], [22, -18], -0.14],
  [9, 8, -0.14, [4, -42], [40, 4], [-22, -18], [24, 0], 0.14],
]
export function dancePose(x, floor, r, seed = 0) {
  const i = Math.floor(r.count), k = ease((r.count - i) * 1.7), move = (q) => MOVES[(((q * [1, 3, 5, 7][seed % 4] + seed) % 8) + 8) % 8], a = move(i - 1), b = move(i)
  const v = (p) => Array.isArray(a[p]) ? [mix(a[p][0], b[p][0], k), mix(a[p][1], b[p][1], k)] : mix(a[p], b[p], k)
  const hop = Math.sin(k * Math.PI) * 5, lf = v(5), rf = v(6)
  return {
    hip: [x + v(0), floor - 90 + v(1) - hop * 0.4], lean: v(2), lh: v(3), rh: v(4), tilt: v(7),
    lf: [x + lf[0], floor + lf[1] - hop * 0.3], rf: [x + rf[0], floor + rf[1]],
    swing: ((b[0] - a[0]) / 14) * Math.sin(k * Math.PI),
  }
}

function dance(g, c, t, r, m) {
  const on = r.lift, zoom = 1 + (1 - on) * 0.1 + r.flash * 0.05
  g.translate(180, 380); g.scale(zoom, zoom); g.translate(-180, -380)
  // camera
  g.fillStyle = vert(g, 0, 470, shade(m.sky[0], 0.02), shade(m.sky[1], -0.28)); g.fillRect(-40, -40, 440, 520)
  g.fillStyle = vert(g, 470, 660, shade(m.sky[1], -0.5), shade(m.sky[0], -0.45)); g.fillRect(-40, 470, 440, 240)
  g.fillStyle = shade(m.sky[0], -0.3); g.fillRect(-40, 464, 440, 8)
  // fereastra
  g.save()
  g.beginPath(); g.roundRect(28, 168, 112, 150, 4); g.clip()
  g.fillStyle = vert(g, 168, 318, '#0b1030', shade(m.a, -0.5)); g.fillRect(28, 168, 112, 150)
  city(g, 40, 318, 5, 0.5, '#0a0d22', ['#ffd98a', m.b], 0.5 + on * 0.5)
  g.restore()
  g.strokeStyle = shade(m.sky[1], 0.12); g.lineWidth = 6; g.strokeRect(28, 168, 112, 150)
  g.lineWidth = 3; g.beginPath(); g.moveTo(84, 168); g.lineTo(84, 318); g.stroke()
  // raft cu viniluri si o planta
  box(g, 238, 330, 104, 7, 2, shade(m.sky[1], 0.2))
  for (let i = 0; i < 9; i++) box(g, 244 + i * 7, 296 + rnd(i) * 5, 5.5, 34, 1, shade([m.a, m.b, '#f4f1ff'][i % 3], -0.45))
  g.strokeStyle = '#2f8f6a'; g.lineWidth = 4; g.lineCap = 'round'
  for (let i = -2; i < 3; i++) { g.beginPath(); g.moveTo(327, 313); g.quadraticCurveTo(327 + i * 6, 292, 327 + i * 11, 286 + Math.abs(i) * 6); g.stroke() }
  box(g, 318, 312, 18, 18, 3, '#c96f4a')
  // neon
  const power = 0.12 + on * (0.72 + r.pulse * 0.35)
  if (m.calm) neon(g, m.a, 6, power, () => { g.moveTo(290, 262); g.bezierCurveTo(250, 232, 262, 196, 290, 214); g.bezierCurveTo(318, 196, 330, 232, 290, 262) })
  else neon(g, m.a, 6, power, () => { g.moveTo(284, 176); g.lineTo(262, 222); g.lineTo(288, 222); g.lineTo(268, 270); g.lineTo(316, 208); g.lineTo(290, 208); g.lineTo(308, 176); g.closePath() })
  neon(g, m.b, 5, 0.18 + on * (0.6 + r.pulse * 0.4), () => { g.moveTo(-40, 30); g.lineTo(400, 30) })
  // boxa
  box(g, 22, 404, 56, 92, 6, '#14152a')
  for (const [y, s] of [[432, 13], [468, 19]]) {
    const q = s * (1 + on * r.pulse * 0.1)
    g.fillStyle = '#2a2d4d'; g.beginPath(); g.arc(50, y, q, 0, TAU); g.fill()
    g.fillStyle = '#0c0d1c'; g.beginPath(); g.arc(50, y, q * 0.55, 0, TAU); g.fill()
  }
  // covor
  g.fillStyle = shade(m.a, -0.55); g.beginPath(); g.ellipse(186, 578, 148, 36, 0, 0, TAU); g.fill()
  g.strokeStyle = shade(m.a, -0.25); g.lineWidth = 3; g.beginPath(); g.ellipse(186, 578, 132, 30, 0, 0, TAU); g.stroke()
  glow(g, 290, 225, 190, m.a, on * (0.34 + r.pulse * 0.22))
  glow(g, 60, 60, 230, m.b, on * (0.26 + r.pulse * 0.16))
  glow(g, 186, 590, 190, m.a, on * (0.2 + r.pulse * 0.2))
  if (!m.calm && on > 0.5) {
    for (let i = 0; i < 4; i++) {
      const col = i % 2 ? m.a : m.b
      g.save()
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.1 + r.pulse * 0.1
      g.translate(40 + i * 95, 30); g.rotate(Math.sin(t * 0.9 + i * 1.7) * 0.5)
      g.fillStyle = vert(g, 0, 520, col, col + '00')
      g.beginPath(); g.moveTo(-3, 0); g.lineTo(3, 0); g.lineTo(64, 535); g.lineTo(-64, 535); g.fill()
      g.restore()
    }
  }
  // personajele
  const light = { dark: 0.42 - on * 0.32, left: m.b, right: m.a, power: 0.12 + on * 0.2, rim: on > 0.5 && m.a }
  const shadow = (x, w) => { g.fillStyle = 'rgba(5,3,20,.42)'; g.beginPath(); g.ellipse(x, 586, w, 8, 0, 0, TAU); g.fill() }
  g.translate(180, 580); g.scale(1.42, 1.42); g.translate(-180, -580)
  if (m.calm) { // doi, dans lent, tinandu-se de maini
    const s = Math.sin((r.count / 4) * Math.PI) * on, b = Math.sin(t * 1.5) * 1.5
    const up = on * (0.5 + 0.5 * Math.sin((r.count / 8) * Math.PI - 1)), gap = mix(44, 38, on)
    const x1 = 180 - gap + s * 10, x2 = 180 + gap + s * 10, hy = 490 + b + Math.abs(s) * 3, hand = [180 + s * 12, 466 - up * 40]
    const eyes = on > 0.5 ? 'shut' : 'open'
    shadow(x1, 30); shadow(x2, 30)
    lit(g, light, (o) => {
      person(o, c.cast.vlad, { hip: [x2, hy - 2], lean: -0.04 + s * 0.06, lh: [hand[0] - (x2 - 18), hand[1] - (hy - 53)], rh: [10, 48], lf: [x2 - 11 + s * 5, 580], rf: [x2 + 13 + s * 5, 580 - Math.max(0, -s) * 4], tilt: -0.12 + s * 0.05, turn: -1, eyes, smile: 0.9 })
      person(o, c.cast.ana, { hip: [x1, hy + 3], lean: 0.04 + s * 0.06, rh: [hand[0] - (x1 + 18), hand[1] - (hy - 48)], lh: [-10, 48], lf: [x1 - 12 + s * 5, 580 - Math.max(0, s) * 4], rf: [x1 + 10 + s * 5, 580], tilt: 0.14 + s * 0.05, turn: 1, eyes, smile: 0.9, swing: s * 0.6 })
    })
  } else {
    let p
    if (r.on) {
      p = dancePose(180, 580, r, c.seed)
      p.mouth = 0.2 + r.pulse * 0.5
      p.eyes = Math.floor(r.count / 4) % 3 === 2 ? 'shut' : 'open'
    } else { // asteapta, apoi se lasa pe genunchi chiar inainte de refren
      const b = Math.sin(r.count * Math.PI) * 2, near = Math.max(0, 0.35 - (c.hit - t))
      p = { hip: [180 + b, 491 - r.pulse * 1.5 + near * 34], lean: 0.02, lh: [-10, 48], rh: [10, 48], lf: [166, 580], rf: [195, 580], tilt: b * 0.04, smile: near ? 1.2 : 0.5 }
    }
    shadow(p.hip[0], 40)
    lit(g, light, (o) => person(o, c.cast.ana, p))
  }
}

// ---------------------------------------------------------------- 2. povestea, varianta linistita: autobuzul

function bus(g, c, t, r, m) {
  const on = r.lift, back = ease(r.since / 2.2), zoom = mix(1.42, 1.04, back)
  g.translate(mix(170, 180, back), 400); g.scale(zoom, zoom); g.translate(-180, -400)
  g.fillStyle = '#080b18'; g.fillRect(-120, -160, 640, 960)
  // orasul de afara
  g.save()
  g.beginPath(); g.roundRect(-14, 92, 390, 330, 22); g.clip()
  g.fillStyle = vert(g, 92, 430, m.sky[0], m.sky[1], shade(m.b, -0.4 + on * 0.15)); g.fillRect(-20, 90, 400, 340)
  city(g, t * 9, 404, 11, 0.72, shade(m.sky[0], 0.1), ['#ffe2a6', m.b], 0.25 + on * 0.5)
  city(g, t * 26, 426, 47, 1.02, shade(m.sky[0], -0.35), ['#ffd27d', '#ffb15c', m.a], 0.35 + on * 0.65)
  g.save()
  g.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 13; i++) { // lumini neclare care trec
    const x = 420 - ((t * (50 + rnd(i) * 120) + rnd(i * 5) * 520) % 520), y = 250 + rnd(i * 9) * 165, s = 9 + rnd(i * 3) * 19
    g.globalAlpha = (0.14 + on * 0.3) * (0.75 + r.pulse * 0.35)
    g.fillStyle = g.strokeStyle = [m.a, m.b, '#ffc46b', '#ff7b54'][i % 4]; g.lineWidth = 1.4
    g.beginPath(); g.arc(x, y, s * (1 + on * r.pulse * 0.12), 0, TAU); g.fill(); g.stroke()
  }
  g.restore()
  g.lineCap = 'round'
  for (let i = 0; i < 46; i++) { // ploaia pe geam
    const y = 92 + ((t * (30 + rnd(i * 2) * 95) + rnd(i) * 360) % 350), x = -10 + rnd(i * 7) * 385, l = 5 + rnd(i * 4) * 17
    g.strokeStyle = 'rgba(205,222,255,.34)'; g.lineWidth = 1 + rnd(i) * 1.1
    g.beginPath(); g.moveTo(x, y); g.lineTo(x - l * 0.22, y - l); g.stroke()
    g.fillStyle = 'rgba(235,243,255,.75)'; g.beginPath(); g.arc(x, y, 1.1 + rnd(i * 8) * 1.2, 0, TAU); g.fill()
  }
  g.restore()
  // interiorul
  g.strokeStyle = '#1b2140'; g.lineWidth = 11; g.beginPath(); g.roundRect(-14, 92, 390, 330, 22); g.stroke()
  g.fillStyle = vert(g, 424, 660, '#1c2246', '#0b0e1f'); g.fillRect(-120, 428, 640, 400)
  g.fillStyle = '#2b3364'; g.fillRect(-120, 428, 640, 7)
  box(g, 322, -80, 9, 900, 4, '#d9a441'); box(g, 324, -80, 2.4, 900, 1, '#ffe3a0')
  const sway = Math.sin(t * 1.3) * 1.6 + Math.sin(t * 3.7) * 0.6
  box(g, 112, 416, 136, 260, 26, '#28306a'); box(g, 122, 426, 116, 240, 20, '#333d82'); box(g, 136, 396, 88, 48, 18, '#3c4894')
  // fata cu castile, telefonul in maini
  const msg = ease((t - c.hit * 0.42) / 0.25), romantic = c.mood === 'romantic'
  g.save()
  g.translate(180 + sway, 560); g.scale(1.75, 1.75); g.translate(-180, -560)
  const e = lit(g, { dark: 0.3 - on * 0.16, left: m.a, right: m.b, power: 0.18 + on * 0.16, rim: on > 0.4 ? m.a : m.b }, (o) => {
    const j = c.cast.mira.pants
    taper(o, [171, 560], [160, 604], 15, 14, shade(j, -0.1)); taper(o, [190, 560], [202, 604], 15, 14, j)
    return person(o, c.cast.mira, {
      hip: [180, 560], lean: 0.02, lh: [14, 40], rh: [-14, 40], tilt: mix(0.14, -0.16, on), turn: mix(0.2, 0.9, on), phones: true,
      eyes: r.on && r.since > 0.5 ? 'shut' : 'open', brow: romantic ? 0 : -0.9 * (1 - on * 0.5), smile: mix(romantic ? 0.6 : -0.5, 0.75, on),
    })
  })
  const px = (e.L[0] + e.R[0]) / 2, py = e.R[1] - 6
  box(g, px - 9.5, py - 14, 19, 32, 3.4, '#0c0e1b'); box(g, px - 2, py - 11, 6, 6, 2, '#2c3358')
  glow(g, px, py - 12, 46, m.b, 0.2 + msg * 0.3 * (1 - on * 0.5))
  g.restore()
  if (msg > 0 && r.since < 1.1) { // mesajul
    const s = pop(msg)
    g.save()
    g.globalAlpha = clamp(msg) * (1 - ease((r.since - 0.6) / 0.4))
    g.translate(248, 478); g.scale(s, s)
    g.fillStyle = '#f5f7ff'; g.beginPath(); g.moveTo(-34, 8); g.lineTo(-52, 26); g.lineTo(-14, 14); g.fill()
    box(g, -46, -22, 108, 38, 14, '#f5f7ff')
    g.fillStyle = '#1a1f3d'; g.font = '600 13.5px Inter, system-ui, sans-serif'; g.textAlign = 'center'
    g.fillText(romantic ? 'ești trează?' : c.mood === 'calm' ? 'ai ajuns?' : 'mai ești acolo?', 8, 2)
    g.restore()
  }
}

// ---------------------------------------------------------------- 2. povestea, varianta de petrecere: terasa

function terrace(g, c, t, r, m) {
  const on = r.lift, zoom = mix(1.12, 1, on) + r.flash * 0.04
  g.translate(180, 400); g.scale(zoom, zoom); g.translate(-180, -400)
  g.fillStyle = vert(g, -20, 420, m.sky[0], m.sky[1], shade(m.a, -0.12)); g.fillRect(-40, -40, 440, 520)
  g.fillStyle = '#fff'
  for (let i = 0; i < 46; i++) { g.globalAlpha = (0.3 + 0.6 * rnd(i * 3)) * (0.6 + 0.4 * Math.sin(t * 2 + i)); g.fillRect(rnd(i) * 360, rnd(i * 7) * 210, 1.6, 1.6) }
  g.globalAlpha = 1
  g.fillStyle = '#ffe9c4'; g.beginPath(); g.arc(286, 158, 21, 0, TAU); g.fill(); glow(g, 286, 158, 95, '#ffe0b0', 0.3)
  city(g, 10, 452, 21, 0.7, shade(m.sky[0], 0.1), ['#ffe2a6', m.b], 0.5 + on * 0.4)
  city(g, 90, 466, 63, 0.95, shade(m.sky[0], -0.3), ['#ffd27d', '#ffb15c', m.a], 0.5 + on * 0.5)
  if (r.on) {
    for (let k = 0; k < 4; k++) { // artificii la inceput de masura
      const n = Math.floor(r.count / 4) - k, age = (r.count - n * 4) * 0.5
      if (n < 0 || age > 2.4) continue
      const x = 60 + rnd(n * 5 + 2) * 240, y = 170 + rnd(n * 9 + 1) * 90, radius = (1 - Math.exp(-age * 2.4)) * 62
      g.save()
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = clamp(1.25 - age * 0.55); g.lineWidth = 2.4; g.lineCap = 'round'
      g.strokeStyle = [m.a, m.b, '#ffd84d'][n % 3]
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * TAU, q = radius * (0.8 + rnd(i + n) * 0.3)
        g.beginPath(); g.moveTo(x + Math.cos(a) * q * 0.7, y + Math.sin(a) * q * 0.7 + age * age * 4); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q + age * age * 5); g.stroke()
      }
      g.restore()
    }
  }
  for (const [y, d, o] of [[225, 46, 0], [256, 34, 1]]) { // ghirlande de becuri
    g.strokeStyle = 'rgba(10,8,30,.7)'; g.lineWidth = 1.6
    g.beginPath(); g.moveTo(-20, y - 20); g.quadraticCurveTo(180, y + d * 2, 380, y - 20); g.stroke()
    for (let i = 0; i < 11; i++) {
      const k = (i + 0.5) / 11, x = -20 + k * 400, yy = ((1 - k) ** 2 + k * k) * (y - 20) + 2 * k * (1 - k) * (y + d * 2) + 6
      const act = 0.35 + on * (Math.abs(i + o + r.n) % 2 ? 0.65 : 0.25 + r.pulse * 0.4)
      glow(g, x, yy, 24, '#ffc56b', act * 0.7)
      g.globalAlpha = 0.5 + act * 0.5; g.fillStyle = '#fff0cd'; g.beginPath(); g.arc(x, yy, 4.2, 0, TAU); g.fill(); g.globalAlpha = 1
    }
  }
  g.fillStyle = shade(m.sky[0], -0.2); g.fillRect(-40, 432, 440, 8)
  for (let i = 0; i < 16; i++) g.fillRect(-20 + i * 27, 438, 4, 90)
  g.fillStyle = vert(g, 520, 660, '#3a2340', '#1c1126'); g.fillRect(-40, 526, 440, 190)
  // prietenii
  const jump = r.on ? Math.abs(Math.sin(r.phase * Math.PI)) : 0
  const cup = (o, [x, y], col) => {
    o.fillStyle = col; o.beginPath(); o.moveTo(x - 5.5, y - 18); o.lineTo(x + 5.5, y - 18); o.lineTo(x + 4, y); o.lineTo(x - 4, y); o.fill()
    o.fillStyle = 'rgba(255,255,255,.6)'; o.fillRect(x - 5.5, y - 18, 11, 2.4)
  }
  g.save()
  g.translate(180, 628); g.scale(1.5, 1.5); g.translate(-180, -628)
  lit(g, { dark: 0.28 - on * 0.2, left: m.b, right: m.a, power: 0.12 + on * 0.16, rim: '#ffc56b' }, (o) => ['dan', 'mira', 'ana'].forEach((who, i) => {
    const side = i - 1, x = 180 + side * 66, j = jump * (9 + (i % 2) * 3), b = Math.sin(r.count * Math.PI + i) * 2, y = 534 + (i === 1 ? 6 : 0) - j
    const p = r.on
      ? { hip: [x + b, y], lean: Math.sin((r.count / 2) * Math.PI + i) * 0.07, lh: [-8, -44 - j * 0.3], rh: [10, i === 1 ? -44 : -34 - r.pulse * 14], tilt: Math.sin((r.count * Math.PI) / 2 + i) * 0.12, mouth: 0.4 + r.pulse * 0.5, eyes: (r.n + i) % 5 === 0 ? 'shut' : 'open', swing: -b * 0.4 }
      : { hip: [x + b * 0.5, y], lean: side * -0.05, lh: [-9, 46], rh: [8, 14], tilt: side * -0.12, turn: -side, smile: 1, mouth: i === 0 && Math.sin(t * 9) > 0 ? 0.35 : 0 }
    p.lf = [x - 13, 628 - j]; p.rf = [x + 13, 628 - j]
    cup(o, person(o, c.cast[who], p).R, ['#ff8a3d', '#5fe0d0', '#ff5fa8'][i])
  }))
  g.restore()
  g.fillStyle = vert(g, 590, 640, '#6b3f3a', '#3d2230'); g.fillRect(-40, 592, 440, 120)
  g.fillStyle = '#8c564b'; g.fillRect(-40, 588, 440, 7)
  if (r.on) {
    for (let i = 0; i < 34; i++) { // confetti
      const fall = r.since * (60 + rnd(i) * 70) - rnd(i * 3) * 400
      if (fall < 0) continue
      g.save()
      g.translate(rnd(i * 7) * 360 + Math.sin(t * 2 + i) * 14, -10 + (fall % 680)); g.rotate(t * 3 + i); g.scale(1, Math.cos(t * 5 + i))
      g.fillStyle = [m.a, m.b, '#ffd84d', '#ffffff'][i % 4]; g.fillRect(-3.5, -2, 7, 4.6)
      g.restore()
    }
  }
}

// ---------------------------------------------------------------- 3. gluma

function car(g, c, t, r, m) {
  const on = r.on, close = on && (r.since < 5.2 || r.since > 8.4), bob = r.pulse * (on ? 5 : 1.2)
  g.save()
  if (close) { const z = 1.5 + Math.min(r.since, 5) * 0.02 + r.flash * 0.12; g.translate(180, 400); g.scale(z, z); g.translate(-250, -392) }
  else { g.translate(180, 340); g.scale(1.06, 1.06); g.translate(-180, -340 + bob * 0.6) }
  g.fillStyle = vert(g, 0, 640, '#0f1126', '#171733'); g.fillRect(-160, -140, 700, 940)
  // strada, prin luneta
  g.save()
  g.beginPath(); g.roundRect(34, 176, 292, 150, 34); g.clip()
  g.fillStyle = vert(g, 176, 326, m.sky[0], m.sky[1]); g.fillRect(30, 170, 300, 160)
  city(g, 30, 322, 33, 0.5, shade(m.sky[0], -0.3), ['#ffd27d', m.b], 0.7)
  for (let i = 0; i < 9; i++) {
    const s = (1 - ((t * 0.42 + i / 9) % 1)) ** 2
    glow(g, 180 + (i % 2 ? 1 : -1) * (14 + s * 190), 296 - s * 76, 7 + s * 34, i % 3 ? '#ffbf69' : m.a, 0.5 + s * 0.5)
  }
  g.restore()
  g.strokeStyle = '#2e3258'; g.lineWidth = 8; g.beginPath(); g.roundRect(34, 176, 292, 150, 34); g.stroke()
  for (const x of [104, 256]) { box(g, x - 48, 330, 96, 320, 30, '#2a2c4f'); box(g, x - 40, 342, 80, 300, 24, '#34375f'); box(g, x - 27, 296, 54, 50, 17, '#3b3f6d') }
  const light = { dark: on ? 0.06 : 0.16, left: m.b, right: m.a, power: on ? 0.16 + r.pulse * 0.16 : 0.12, rim: on && m.a }
  const s1 = Math.sin(r.count * Math.PI), s2 = Math.sin((r.count / 2) * Math.PI)
  const seat = (x, draw) => { g.save(); g.translate(x, 500); g.scale(1.62, 1.62); g.translate(-x, -500); lit(g, light, draw); g.restore() }
  // soferul
  const looking = t > c.hit * 0.45
  seat(104, (o) => person(o, c.cast.dan, {
    hip: [104, 534 - bob * 0.35], lean: s2 * (on ? 0.05 : 0.025), lh: [2, 42], rh: [2, 42], belt: -1, tilt: s1 * (on ? 0.1 : 0.06),
    turn: on ? 0.8 : looking ? 0.9 : 0, mouth: on ? (r.n % 2 ? 0.5 : 0.1) : looking ? 0 : 0.35 * r.pulse, smile: 1.1, brow: on ? 0.6 : 0,
  }))
  // cel caruia "nu-i place"
  let p
  if (!on) p = { hip: [256, 534], lean: 0.03, lh: [32, 30], rh: [-32, 26], belt: 1, tilt: Math.sin(t * 5.5) * 0.1, turn: -0.2 + Math.sin(t * 5.5) * 0.5, eyes: 'roll', brow: -0.6, smile: -0.9 }
  else {
    const big = Math.floor(r.count / 4) % 2 === 1
    p = {
      hip: [256 + s2 * 6, 534 - bob], lean: s2 * 0.12, rh: [-9 + s2 * 2, 2], lh: big ? [-18, -42 - r.pulse * 8] : [-32, 4 - r.pulse * 14], belt: 1,
      tilt: s2 * 0.2 - 0.04, turn: s2 * 0.5, mouth: 0.35 + 0.65 * Math.abs(Math.sin(r.count * Math.PI * 0.75)), eyes: Math.floor(r.count / 2) % 2 ? 'open' : 'shut', brow: -0.8,
    }
  }
  seat(256, (o) => {
    const q = person(o, c.cast.vlad, p)
    if (!on) return
    o.save(); o.translate(q.R[0] - 2, q.R[1]); o.rotate(-0.35); box(o, -5, -19, 10, 25, 2.6, '#0e1020'); box(o, -2.4, -16, 5, 5, 1.6, '#4a5290'); o.restore() // telefonul-microfon
  })
  // volanul si bordul
  g.strokeStyle = '#3d4270'; g.lineWidth = 15; g.beginPath(); g.ellipse(104, 590, 62, 46, 0, Math.PI, TAU); g.stroke()
  g.strokeStyle = '#0d0f1e'; g.lineWidth = 11; g.stroke()
  g.fillStyle = vert(g, 570, 660, '#22264c', '#0b0c1a')
  g.beginPath(); g.moveTo(-160, 600); g.quadraticCurveTo(180, 556, 540, 600); g.lineTo(540, 800); g.lineTo(-160, 800); g.fill()
  g.strokeStyle = on ? m.a : shade(m.b, -0.4); g.lineWidth = 2.4; g.beginPath(); g.moveTo(-160, 606); g.quadraticCurveTo(180, 562, 540, 606); g.stroke()
  if (on) glow(g, 252, 340, 210, m.a, 0.08 + r.pulse * 0.12)
  g.restore()
  const pass = (t * 0.7) % 1 // felinarele care trec
  g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.12 * Math.sin(pass * Math.PI); g.fillStyle = '#ffc27a'
  g.translate(-120 + pass * 700, 0); g.transform(1, 0, -0.35, 1, 0, 0); g.fillRect(0, -60, 90, 900); g.restore()
  if (close) {
    for (let i = 0; i < 5; i++) { // note muzicale
      const k = (r.since * 0.55 + i / 5) % 1
      g.save()
      g.globalAlpha = Math.sin(k * Math.PI) * 0.95; g.fillStyle = i % 2 ? m.b : '#fff'
      g.translate((i % 2 ? 312 : 48) + Math.sin(k * 6 + i) * 12, 360 - k * 170); g.rotate(Math.sin(k * 5 + i) * 0.3)
      g.beginPath(); g.ellipse(0, 0, 8, 6, -0.4, 0, TAU); g.fill(); g.fillRect(5.4, -27, 2.8, 27)
      g.beginPath(); g.moveTo(5.4, -27); g.quadraticCurveTo(19, -23, 17, -10); g.quadraticCurveTo(14, -18, 5.4, -18); g.fill()
      g.restore()
    }
  }
}

// ---------------------------------------------------------------- textul si cadrul final

function caption(g, text, k) {
  if (k <= 0) return
  g.save()
  g.font = '800 23px "Space Grotesk", Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round'
  const wide = g.measureText(text).width, limit = wide > 282 ? Math.max(170, wide * 0.62) : 282 // randuri cam egale
  const lines = ['']
  for (const w of text.split(' ')) {
    const q = (lines.at(-1) + ' ' + w).trim()
    if (g.measureText(q).width > limit) lines.push(w)
    else lines[lines.length - 1] = q
  }
  const s = pop(k)
  g.translate(180, 122); g.scale(s, s); g.globalAlpha = clamp(k * 3)
  lines.forEach((l, i) => {
    g.strokeStyle = 'rgba(8,6,24,.92)'; g.lineWidth = 7; g.strokeText(l, 0, i * 29)
    g.fillStyle = '#fff'; g.fillText(l, 0, i * 29)
  })
  g.restore()
}

export function drawClip(g, w, h, clip, t) {
  const m = MOOD[clip.mood], r = rhythm(clip, t), k = Math.max(w / W, h / H)
  const scene = { room: dance, terrace, bus, car, tractor, beach, concert, street, class: school }[clip.scene]
  g.save()
  g.setTransform(k, 0, 0, k, (w - W * k) / 2, (h - H * k) / 2)
  g.save(); scene(g, clip, t, r, m); g.restore()
  const v = g.createRadialGradient(180, 320, 190, 180, 320, 420)
  v.addColorStop(0, 'rgba(3,2,14,0)'); v.addColorStop(1, 'rgba(3,2,14,.6)')
  g.fillStyle = v; g.fillRect(0, 0, W, H)
  if (r.flash > 0.02) { g.globalAlpha = r.flash * (m.calm ? 0.14 : 0.26); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.globalAlpha = 1 }
  if (r.on) caption(g, clip.text[1], r.since / 0.3)
  else caption(g, clip.text[0], t / 0.3)
  g.restore()
}
