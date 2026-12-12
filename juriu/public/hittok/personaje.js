// Personajele si uneltele de desen folosite de clipuri.js. Totul e desenat din cod, fara imagini.

export const TAU = Math.PI * 2
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const mix = (a, b, k) => a + (b - a) * k
export const ease = (k) => { k = clamp(k); return k * k * (3 - 2 * k) }
export const pop = (k) => { k = clamp(k); return 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2 }
export const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }

export const shade = (hex, k) => { // k<0 inchide, k>0 deschide
  const n = parseInt(hex.slice(1), 16), f = (v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join('')
}

// membru: doua cercuri unite
export function taper(g, a, b, ra, rb, fill) {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const an = Math.atan2(b[1] - a[1], b[0] - a[0]), k = Math.acos(clamp((ra - rb) / d, -1, 1))
  g.fillStyle = fill
  g.beginPath()
  g.arc(a[0], a[1], ra, an + k, an - k + TAU)
  g.arc(b[0], b[1], rb, an - k, an + k)
  g.closePath()
  g.fill()
}

// unde ajunge cotul sau genunchiul
function joint(a, b, l1, l2, side) {
  let dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1
  const m = (l1 + l2) * 0.998
  if (d > m) { dx *= m / d; dy *= m / d; d = m }
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x))
  const bend = (s) => [a[0] + (dx / d) * x - (dy / d) * h * s, a[1] + (dy / d) * x + (dx / d) * h * s], p = bend(1), q = bend(-1)
  return {
    mid: (p[0] - q[0]) * side > 0 ? p : q, // side: -1 se indoaie spre stanga, 1 spre dreapta
    end: [a[0] + dx, a[1] + dy],
  }
}

export const CAST = {
  ana: { skin: '#e8a87c', hair: '#3a1c28', style: 'long', top: '#f4f1ff', in: '#ff5fa8', pants: '#4a5ca8', shoe: '#ffffff', crop: true },
  vlad: { skin: '#d9986c', hair: '#1c1512', style: 'fade', top: '#2f8d78', in: '#f2f2f2', pants: '#2c3050', shoe: '#f0f0f0' },
  mira: { skin: '#f0bd97', hair: '#8a3b22', style: 'bun', top: '#ffb02e', in: '#fff4dd', pants: '#643a80', shoe: '#ffffff' },
  dan: { skin: '#b97a50', hair: '#17110f', style: 'curly', top: '#6a5cff', in: '#ffffff', pants: '#2b2f45', shoe: '#ffd84d' },
}

// p: hip [x,y], lean, lh/rh = mainile fata de umeri, lf/rf = picioarele (absolut), tilt, turn, mouth, eyes, smile
export function person(g, look, p) {
  const { skin, hair, top, pants, shoe } = look, hip = p.hip, ln = p.lean || 0
  const R = (x, y) => [hip[0] + x * Math.cos(ln) - y * Math.sin(ln), hip[1] + x * Math.sin(ln) + y * Math.cos(ln)]
  const sl = R(-18, -51), sr = R(18, -51), neck = R(0, -58)
  const L = p.lh && joint(sl, [sl[0] + p.lh[0], sl[1] + p.lh[1]], 29, 27, -1)
  const Q = p.rh && joint(sr, [sr[0] + p.rh[0], sr[1] + p.rh[1]], 29, 27, 1)
  const arm = (s, j, c) => {
    const a = Math.atan2(j.end[1] - j.mid[1], j.end[0] - j.mid[0])
    const wrist = [mix(j.mid[0], j.end[0], 0.82), mix(j.mid[1], j.end[1], 0.82)]
    taper(g, wrist, j.end, 4.8, 5.2, skin)
    taper(g, j.end, [j.end[0] + Math.cos(a) * 6, j.end[1] + Math.sin(a) * 6], 5.4, 3.8, skin)
    taper(g, s, j.mid, 8.8, 7, c)
    taper(g, j.mid, wrist, 7, 6, c)
  }

  if (p.lf) {
    for (const [side, foot] of [[-1, p.lf], [1, p.rf]]) {
      const top = R(side * 9, 0), d = Math.hypot(foot[0] - top[0], foot[1] - top[1])
      const l = mix(47, Math.min(47, d * 0.503), ease((d - 72) / 14)), j = joint(top, foot, l, l, side), c = side < 0 ? shade(pants, -0.16) : pants, e = j.end
      taper(g, R(side * 9, 0), j.mid, 12.5, 9.5, c)
      taper(g, j.mid, e, 9.5, 7.2, c)
      g.fillStyle = shoe
      g.beginPath(); g.ellipse(e[0] + side * 4, e[1] + 5, 12, 6.5, 0, 0, TAU); g.fill()
      g.fillStyle = shade(shoe, -0.35)
      g.fillRect(e[0] + side * 4 - 11, e[1] + 8.5, 22, 3)
    }
  }

  // capul sta pe gat; parul lung se deseneaza in spatele trunchiului
  const turnHead = (p.tilt || 0) + ln, hc = [neck[0] + Math.sin(turnHead) * 23, neck[1] - Math.cos(turnHead) * 23]
  const sw = p.swing || 0
  if (look.style === 'long') {
    const [x, y] = hc
    g.fillStyle = shade(hair, -0.15)
    g.beginPath()
    g.moveTo(x - 18, y - 4)
    g.bezierCurveTo(x - 27 - sw * 5, y + 20, x - 25 - sw * 11, y + 40, x - 19 - sw * 14, y + 55)
    g.quadraticCurveTo(x - sw * 12, y + 61, x + 19 - sw * 14, y + 55)
    g.bezierCurveTo(x + 25 - sw * 11, y + 40, x + 27 - sw * 5, y + 20, x + 18, y - 4)
    g.fill()
  }

  // trunchiul
  const w = look.crop ? 14 : 17, hl = look.crop ? -13 : 5
  if (look.crop) {
    g.fillStyle = skin
    g.beginPath(); g.moveTo(...R(-13, -24)); g.lineTo(...R(13, -24)); g.lineTo(...R(14, 0)); g.lineTo(...R(-14, 0)); g.fill()
  }
  taper(g, R(-6, 0), R(6, 0), 12, 12, pants)
  g.fillStyle = top
  g.beginPath()
  g.moveTo(...R(-9, -60))
  g.quadraticCurveTo(...R(-25, -60), ...R(-25, -46))
  g.quadraticCurveTo(...R(-w - 3, -28), ...R(-w, hl))
  g.quadraticCurveTo(...R(0, hl + 5), ...R(w, hl))
  g.quadraticCurveTo(...R(w + 3, -28), ...R(25, -46))
  g.quadraticCurveTo(...R(25, -60), ...R(9, -60))
  g.fill()
  taper(g, R(0, -56), [mix(neck[0], hc[0], 0.6), mix(neck[1], hc[1], 0.6)], 6.5, 6.5, shade(skin, -0.16))
  g.fillStyle = look.in
  g.beginPath(); g.moveTo(...R(-9, -60)); g.quadraticCurveTo(...R(0, -42), ...R(9, -60)); g.quadraticCurveTo(...R(0, -50), ...R(-9, -60)); g.fill()
  if (p.belt) {
    g.strokeStyle = '#11131f'; g.lineWidth = 6
    g.beginPath(); g.moveTo(...R(p.belt * 20, -56)); g.lineTo(...R(-p.belt * 15, 2)); g.stroke()
  }

  g.save()
  g.translate(hc[0], hc[1])
  g.rotate(turnHead)
  head(g, look, p)
  g.restore()
  if (L) arm(sl, L, shade(top, -0.12))
  if (Q) arm(sr, Q, shade(top, -0.06))
  return { L: L && L.end, R: Q && Q.end, head: hc }
}

function head(g, look, p) {
  const { skin, hair, style } = look, tx = (p.turn || 0) * 5
  g.fillStyle = shade(skin, -0.12)
  for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 16.5 - tx * 0.4, 2, 3.6, 5, 0, 0, TAU); g.fill() }
  g.fillStyle = skin
  g.beginPath()
  g.moveTo(-16.5, -6)
  g.bezierCurveTo(-17, 10, -10, 20, 0, 20.5)
  g.bezierCurveTo(10, 20, 17, 10, 16.5, -6)
  g.bezierCurveTo(16, -24, -16, -24, -16.5, -6)
  g.fill()

  g.lineCap = 'round'
  for (const s of [-1, 1]) {
    const x = s * 6.8 + tx, y = 0.5
    if (p.eyes === 'shut') {
      g.strokeStyle = '#2a1512'; g.lineWidth = 1.9
      g.beginPath(); g.arc(x, y - 1.5, 3.4, 0.25, Math.PI - 0.25); g.stroke()
    } else {
      const roll = p.eyes === 'roll'
      g.fillStyle = '#fff'
      g.beginPath(); g.ellipse(x, y, 3.9, 4, 0, 0, TAU); g.fill()
      g.fillStyle = '#23130f'
      g.beginPath(); g.arc(x + tx * 0.2 + (roll ? 1.2 : 0), y + (roll ? -1.4 : 0.2), 2.5, 0, TAU); g.fill()
      g.fillStyle = '#fff'
      g.beginPath(); g.arc(x + 0.9 + tx * 0.2, y - 1, 0.8, 0, TAU); g.fill()
      if (roll) { g.fillStyle = shade(skin, -0.1); g.beginPath(); g.ellipse(x, y - 3.4, 4.8, 2.6, 0, 0, TAU); g.fill() }
    }
    const b = p.brow || 0
    g.strokeStyle = shade(hair, 0.06); g.lineWidth = 2
    g.beginPath(); g.moveTo(x - s * 3.4, y - 6.6 + b * 1.7); g.lineTo(x + s * 3.8, y - 7.1 - b * 1.2); g.stroke()
  }
  g.strokeStyle = shade(skin, -0.28); g.lineWidth = 1.5
  g.beginPath(); g.moveTo(tx * 1.3, 3); g.quadraticCurveTo(tx * 1.3 + 2.2, 6, tx * 1.3 - 0.6, 6.6); g.stroke()

  const m = p.mouth || 0
  if (m > 0.12) {
    g.fillStyle = '#6b1726'
    g.beginPath(); g.ellipse(tx, 12 + m, 3.6 + m * 1.8, 1.4 + m * 4, 0, 0, TAU); g.fill()
    g.fillStyle = '#fff'; g.fillRect(tx - 3, 11 - m * 2.4, 6, 1.6)
  } else {
    const s = p.smile ?? 0.6
    g.strokeStyle = '#8c3a3a'; g.lineWidth = 1.9
    g.beginPath(); g.moveTo(tx - 4.6, 12 - s); g.quadraticCurveTo(tx, 12 + s * 3.4, tx + 4.6, 12 - s); g.stroke()
  }
  g.fillStyle = 'rgba(255,90,90,.16)'
  for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 10 + tx * 0.7, 8, 3.8, 0, TAU); g.fill() }

  g.fillStyle = hair
  g.beginPath()
  if (style === 'long') {
    g.moveTo(-18.5, 9); g.bezierCurveTo(-22, -30, 22, -30, 18.5, 9)
    g.bezierCurveTo(16, -2, 13, -8, 3, -13); g.bezierCurveTo(-8, -9, -15, -5, -18.5, 9)
  } else if (style === 'bun') {
    g.arc(0, -25, 8.5, 0, TAU); g.moveTo(-17.5, 0); g.bezierCurveTo(-20, -28, 20, -28, 17.5, 0); g.bezierCurveTo(10, -12, -6, -14, -17.5, 0)
  } else if (style === 'fade') {
    g.moveTo(-16.8, -5); g.bezierCurveTo(-18, -27, 18, -29, 16.8, -5); g.quadraticCurveTo(14, -12, 8, -12.5); g.lineTo(-11, -11); g.quadraticCurveTo(-15, -10, -16.8, -5)
  } else {
    for (let i = 0; i < 13; i++) {
      const a = Math.PI * (0.96 + (i / 12) * 1.08), r = 15.5 + (i % 2) * 2, x = Math.cos(a) * r, y = Math.sin(a) * r * 1.05 - 3
      g.moveTo(x + 6.6, y); g.arc(x, y, 6.6, 0, TAU)
    }
  }
  g.fill()

  if (p.shades) { // ochelarii de soare cad pe nas
    const y = -34 * (1 - p.shades)
    g.globalAlpha = clamp(p.shades * 2); g.fillStyle = '#101018'
    g.beginPath(); g.roundRect(tx - 14.5, y - 4, 13, 9, 3.5); g.roundRect(tx + 1.5, y - 4, 13, 9, 3.5); g.rect(tx - 16, y - 4.5, 32, 2.6); g.fill()
    g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(tx - 11.5, y - 1.5, 4, 1.6); g.fillRect(tx + 4.5, y - 1.5, 4, 1.6); g.globalAlpha = 1
  }
  if (p.phones) {
    g.strokeStyle = '#f5f5ff'; g.lineWidth = 3.6
    g.beginPath(); g.arc(0, -4, 20, Math.PI * 1.03, -0.1); g.stroke()
    g.fillStyle = '#f5f5ff'
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 19, 2, 4.8, 8, 0, 0, TAU); g.fill() }
  }
}

// Deseneaza separat si coloreaza cu lumina scenei, ca personajul sa faca parte din ea.
let layer
export function lit(g, light, draw) {
  const w = g.canvas.width, h = g.canvas.height, scale = Math.abs(g.getTransform().a)
  layer ||= document.createElement('canvas')
  if (layer.width !== w || layer.height !== h) { layer.width = w; layer.height = h }
  const o = layer.getContext('2d')
  o.globalCompositeOperation = 'source-over'; o.globalAlpha = 1
  o.setTransform(1, 0, 0, 1, 0, 0)
  o.clearRect(0, 0, w, h)
  o.setTransform(g.getTransform())
  const result = draw(o)
  o.setTransform(1, 0, 0, 1, 0, 0)
  o.globalCompositeOperation = 'source-atop'
  o.globalAlpha = light.dark; o.fillStyle = '#0a0820'; o.fillRect(0, 0, w, h)
  const v = o.createLinearGradient(0, 0, w, 0)
  v.addColorStop(0, light.left); v.addColorStop(0.5, light.left + '00'); v.addColorStop(0.5, light.right + '00'); v.addColorStop(1, light.right)
  o.globalAlpha = light.power; o.fillStyle = v; o.fillRect(0, 0, w, h)
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  if (light.rim) { g.shadowColor = light.rim; g.shadowBlur = 5 * scale }
  g.drawImage(layer, 0, 0)
  g.restore()
  return result
}

export function glow(g, x, y, r, c, a = 1) {
  const v = g.createRadialGradient(x, y, 0, x, y, r)
  v.addColorStop(0, c); v.addColorStop(1, c + '00')
  g.save()
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = clamp(a); g.fillStyle = v
  g.fillRect(x - r, y - r, r * 2, r * 2)
  g.restore()
}
export const box = (g, x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill() }
export const vert = (g, y0, y1, ...cs) => { const v = g.createLinearGradient(0, y0, 0, y1); cs.forEach((c, i) => v.addColorStop(i / (cs.length - 1), c)); return v }

export function neon(g, c, w, power, path) {
  g.save()
  g.lineCap = g.lineJoin = 'round'; g.lineWidth = w
  g.strokeStyle = shade(c, -0.6); g.beginPath(); path(); g.stroke()
  g.globalAlpha = clamp(power)
  g.shadowColor = c; g.shadowBlur = 34; g.strokeStyle = c; g.stroke(); g.stroke()
  g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = w * 0.36; g.stroke()
  g.restore()
}

export function city(g, off, base, seed, scale, color, lights, power) {
  for (let i = 0; i < 16; i++) {
    const w = (34 + rnd(seed + i) * 34) * scale, span = 16 * 52 * scale, h = (70 + rnd(seed + i * 3) * 170) * scale
    const x = ((i * 52 * scale - off) % span + span) % span - 70 * scale
    if (x > 400) continue
    g.globalAlpha = 1; g.fillStyle = color; g.fillRect(x, base - h, w, h)
    for (let a = 0; a < Math.floor(w / (9 * scale)) - 1; a++) {
      for (let b = 0; b < Math.floor(h / (13 * scale)) - 1; b++) {
        const q = rnd(seed + i * 31 + a * 7 + b * 13)
        if (q > 0.35 + power * 0.35) continue
        g.globalAlpha = clamp(0.25 + 0.75 * power * (0.5 + q))
        g.fillStyle = lights[Math.floor(q * 97) % lights.length]
        g.fillRect(x + (6 + a * 9) * scale, base - h + (8 + b * 13) * scale, 4.5 * scale, 6.5 * scale)
      }
    }
  }
  g.globalAlpha = 1
}
