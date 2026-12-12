// Liniile de pe ecranul mare, desenate pe un canvas 2D pus peste harta.
//   const lines = makeLines((agentId) => [x, y])   // pozitia pe ecran; null daca nu se vede
//   lines.bot(from, to)                            // subtire: boti intre ei
//   lines.crowd(event)                             // aurie, stralucitoare: evenimentul "action" din live.js
//   lines.draw(ctx, performance.now())             // la fiecare cadru
const GOLD = '#ffd25e', STATE = ['#8d89a8', '#ff5d6c', '#f4f1ff', '#ff5fae']
const MAX_BOTS = 40, STEP = 750, LIFE = 4200

function arc(from, to) { // o bolta usoara, ca liniile sa nu se suprapuna
  const dx = to[0] - from[0], dy = to[1] - from[1], bend = Math.min(60, Math.hypot(dx, dy) * 0.22)
  return [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - bend]
}
const at = (a, c, b, k) => [0, 1].map((i) => (1 - k) ** 2 * a[i] + 2 * k * (1 - k) * c[i] + k * k * b[i])
function path(g, a, c, b, k) { // doar prima parte, cat a ajuns
  const m = [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k], e = at(a, c, b, k)
  g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(...m, ...e); g.stroke()
  return e
}

export function makeLines(project) {
  let bots = [], gold = [], rings = [], people = new Map()
  return {
    bot(from, to) { bots.push({ from, to, start: performance.now() }); if (bots.length > MAX_BOTS) bots.shift() },
    people(list) { people = new Map(list.map((p) => [p.id, p])) },
    person(p) { people.set(p.id, p) },
    clear() { bots = []; gold = []; rings = []; people = new Map() },
    crowd(event) {
      const start = performance.now(), { person, action, lines } = event
      people.set(person.id, person)
      rings.push({ agent: person.agent_id, start, color: action === 'skip' || action === 'dislike' ? '#ff5d6c' : action.startsWith('un') ? '#8d89a8' : GOLD })
      for (const [from, to, state, step] of lines) gold.push({ from, to, state, start: start + (step - 1) * STEP, main: step === 1 })
      if (gold.length > 300) gold = gold.slice(-300)
    },
    draw(g, now) {
      g.save()
      g.lineCap = 'round'
      bots = bots.filter((l) => now - l.start < 1500)
      g.strokeStyle = '#b9b2ff'; g.lineWidth = 1
      for (const l of bots) {
        const a = project(l.from), b = project(l.to), k = (now - l.start) / 1500
        if (!a || !b) continue
        g.globalAlpha = 0.34 * Math.sin(k * Math.PI)
        path(g, a, arc(a, b), b, Math.min(1, k * 2))
      }
      gold = gold.filter((l) => now - l.start < LIFE)
      g.globalCompositeOperation = 'lighter'
      for (const l of gold) {
        const t = now - l.start, a = project(l.from), b = project(l.to)
        if (t < 0 || !a || !b) continue
        const k = Math.min(1, t / STEP), fade = Math.min(1, (LIFE - t) / 1400), c = arc(a, b)
        g.strokeStyle = GOLD
        g.globalAlpha = 0.22 * fade; g.lineWidth = l.main ? 8 : 5; path(g, a, c, b, k)
        g.globalAlpha = (l.main ? 1 : 0.7) * fade; g.lineWidth = l.main ? 2.4 : 1.5
        const head = path(g, a, c, b, k)
        g.fillStyle = k < 1 ? '#fff' : STATE[l.state] // la capat: rosu skip, alb ascultat, roz iubit
        g.globalAlpha = fade; g.beginPath(); g.arc(...head, k < 1 ? 4 : 4.5, 0, Math.PI * 2); g.fill()
      }
      g.globalCompositeOperation = 'source-over'
      rings = rings.filter((r) => now - r.start < 900)
      for (const r of rings) {
        const p = project(r.agent), k = (now - r.start) / 900
        if (!p) continue
        g.globalAlpha = 1 - k; g.strokeStyle = r.color; g.lineWidth = 3; g.beginPath(); g.arc(...p, 8 + k * 30, 0, Math.PI * 2); g.stroke()
      }
      g.font = '600 14px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round'
      for (const p of people.values()) {
        const q = project(p.agent_id)
        if (!q) continue
        g.globalAlpha = p.online ? 1 : 0.4
        g.shadowColor = GOLD; g.shadowBlur = 18; g.fillStyle = GOLD; g.beginPath(); g.arc(...q, 6.5 + Math.sin(now / 500 + p.id) * 0.8, 0, Math.PI * 2); g.fill()
        g.shadowBlur = 0; g.fillStyle = '#fff'; g.beginPath(); g.arc(...q, 2.6, 0, Math.PI * 2); g.fill()
        g.strokeStyle = 'rgba(14,10,34,.85)'; g.lineWidth = 4; g.strokeText(p.nickname, q[0], q[1] - 14); g.fillStyle = '#fff'; g.fillText(p.nickname, q[0], q[1] - 14)
      }
      g.restore()
    },
  }
}
