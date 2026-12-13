// Ce se vede pe telefonul 3D de la final: aceleasi 3 clipuri HitTok pe care le primeste juriul, cu reactiile salii.
//   const feed = createFeed(clips, { title, artist }); feed.draw(secunde); feed.next(); feed.counts(m.clips); feed.react(porecla, text, actiune)
// Desenat intr-un canvas simplu, ca sa poata fi pus pe sticla telefonului.
import { drawClip } from '../hittok/clipuri.js'
import { HEART, ICON, STATUS, num, postOf } from '../hittok/hittok.js'

const W = 393, H = 825, NAV = 83, SCALE = 1.4, FONT = '-apple-system, "SF Pro Text", "Segoe UI", system-ui, sans-serif'
const px = (v) => Math.round(v * SCALE)
const layer = (w, h) => { const c = document.createElement('canvas'); c.width = px(w); c.height = px(h); const g = c.getContext('2d'); return { c, g } }
const ease = (k) => 1 - (1 - Math.min(1, k)) ** 3

function picture(svg, fill = '#fff') {
  const image = new Image()
  image.src = `data:image/svg+xml,${encodeURIComponent(svg.replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" color="${fill}" `).replace('fill="none"', `fill="${svg === ICON.heart ? fill : 'none'}"`))}`
  return image
}

export function createFeed(clips, { title, artist }) {
  const screen = layer(W, H), clip = layer(W, H - NAV), posts = clips.map(postOf), song = [title, artist].filter(Boolean).join(' · ')
  const art = { heart: picture(ICON.heart), liked: picture(ICON.heart, '#ff2d55'), comment: picture(ICON.comment), save: picture(ICON.save), share: picture(ICON.share), home: picture(ICON.home), friends: picture(ICON.friends, '#a3a3ab'), inbox: picture(ICON.inbox, '#a3a3ab'), me: picture(ICON.me, '#a3a3ab'), note: picture(ICON.note), status: picture(STATUS) }
  let covers = [], frame = null, room = null, at = 0, swipe = 0, notes = [], hearts = []
  const heart = new Path2D(HEART)

  const text = (g, words, x, y, size, weight = 400, color = '#fff', align = 'left') => { g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = align; g.fillText(words, x, y) }
  function lines(g, words, width) { // cel mult doua randuri
    const out = ['']
    for (const w of words.split(' ')) { const next = `${out.at(-1)} ${w}`.trim(); if (g.measureText(next).width <= width) out[out.length - 1] = next; else out.push(w) }
    return out.length > 2 ? [out[0], `${out[1]}…`] : out
  }

  function paint() { // tot ce nu se misca: o data, apoi doar cand se schimba cifrele
    covers = clips.map((c, k) => {
      const { c: canvas, g } = layer(W, H - NAV), p = posts[k], live = room?.[c.kind] ?? {}, bottom = H - NAV
      g.scale(SCALE, SCALE)
      const dark = g.createLinearGradient(0, bottom * 0.54, 0, bottom)
      dark.addColorStop(0, 'rgba(0,0,0,0)'); dark.addColorStop(1, 'rgba(0,0,0,.66)'); g.fillStyle = dark; g.fillRect(0, bottom * 0.54, W, bottom)
      g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 3 * SCALE
      const rail = [[live.like ? art.liked : art.heart, p.likes + (live.like ?? 0), 35], [art.comment, p.comments.length + (live.comment ?? 0), 35], [art.save, p.saves + (live.save ?? 0), 33], [art.share, p.shares + (live.share ?? 0) + (live.repost ?? 0), 35]]
      rail.forEach(([image, count, size], i) => { const y = bottom - 262 + i * 66; g.drawImage(image, W - 34 - size / 2, y - size / 2, size, size); text(g, num(count), W - 34, y + 33, 13, 600, '#fff', 'center') })
      g.font = `400 15px ${FONT}`
      const tag = lines(g, p.tag, W - 100), top = bottom - 62 - tag.length * 20
      text(g, p.user, 12, top, 17, 700); tag.forEach((l, i) => text(g, l, 12, top + 22 + i * 20, 15))
      text(g, `${p.age} ani, ${p.city}. Personaj virtual`, 12, bottom - 38, 12.5, 400, 'rgba(255,255,255,.85)')
      g.drawImage(art.note, 12, bottom - 27, 14, 14); text(g, song, 32, bottom - 15, 14)
      g.shadowBlur = 0
      g.font = `600 13px ${FONT}`; const sign = 'Generat cu AI', wide = g.measureText(sign).width + 16
      g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.roundRect(12, top - 46, wide, 24, 6); g.fill(); text(g, sign, 20, top - 29, 13, 600)
      return canvas
    })
    const f = layer(W, H), g = f.g
    g.scale(SCALE, SCALE)
    g.fillStyle = '#000'; g.fillRect(0, H - NAV, W, NAV)
    g.drawImage(art.status, W - 30 - 78, 24, 78, 14)
    ;[['home', 'Acasă', '#fff'], ['friends', 'Prieteni', '#a3a3ab'], null, ['inbox', 'Mesaje', '#a3a3ab'], ['me', 'Profil', '#a3a3ab']].forEach((n, i) => {
      const x = W / 10 * (i * 2 + 1), y = H - NAV + 12
      if (!n) { g.fillStyle = '#38d9e8'; g.beginPath(); g.roundRect(x - 23, y, 38, 28, 8); g.fill(); g.fillStyle = '#ff2d55'; g.beginPath(); g.roundRect(x - 15, y, 38, 28, 8); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x - 19, y, 38, 28, 8); g.fill(); return text(g, '+', x, y + 22, 24, 600, '#000', 'center') }
      g.drawImage(art[n[0]], x - 12.5, y, 25, 25); text(g, n[1], x, y + 39, 11, 500, n[2], 'center')
    })
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(W / 2 - 68, H - 12, 136, 5, 3); g.fill()
    frame = f.c
  }
  paint()
  for (const image of Object.values(art)) image.decode().then(paint, () => {})

  function page(k, t, y) {
    drawClip(clip.g, clip.c.width, clip.c.height, clips[k], t)
    screen.g.drawImage(clip.c, 0, y); screen.g.drawImage(covers[k], 0, y)
  }

  return {
    canvas: screen.c, seconds: 15,
    get clip() { return clips[at] },
    pick(kind) { const k = clips.findIndex((c) => c.kind === kind); if (k !== at) { at = k; swipe = performance.now() } },
    next() { at = (at + 1) % clips.length; swipe = performance.now() },
    counts(clipsOfRoom) { room = clipsOfRoom ?? null; paint() },
    react(name, words, action) {
      const now = performance.now()
      notes = [{ name, words, now }, ...notes].slice(0, 3)
      if (['like', 'repost', 'share', 'save'].includes(action)) for (let i = 0; i < 4; i++) hearts.push({ x: W - 60 - Math.random() * 60, now: now + i * 110, turn: Math.random() * 0.8 - 0.4, size: 1.5 + Math.random() * 1.6 })
      hearts = hearts.slice(-40)
    },
    quiet() { notes = []; hearts = [] },
    draw(t) {
      const { g, c } = screen, now = performance.now(), k = ease((now - swipe) / 420), high = clip.c.height
      g.setTransform(1, 0, 0, 1, 0, 0)
      if (swipe && k < 1) { page((at + clips.length - 1) % clips.length, 14.9, -k * high); page(at, t, (1 - k) * high) } else page(at, t, 0)
      g.drawImage(frame, 0, 0)
      g.setTransform(SCALE, 0, 0, SCALE, 0, 0)
      g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(0, H - NAV, W, 2.5); g.fillStyle = '#fff'; g.fillRect(0, H - NAV, W * Math.min(1, t / 15), 2.5)
      text(g, new Date().toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' }), 46, 38, 17, 600)
      text(g, 'Urmărești', W / 2 - 14, 82, 17, 600, 'rgba(255,255,255,.66)', 'right'); text(g, 'Pentru tine', W / 2 + 6, 82, 17, 700); g.fillRect(W / 2 + 36, 90, 28, 3)
      hearts = hearts.filter((h) => now - h.now < 1900)
      for (const h of hearts) {
        const a = (now - h.now) / 1900
        if (a < 0) continue
        g.save(); g.translate(h.x + Math.sin(a * 7 + h.turn * 9) * 14, H - 360 - a * 260); g.rotate(h.turn); g.scale(h.size * Math.min(1, a * 8), h.size * Math.min(1, a * 8)); g.globalAlpha = Math.min(1, (1 - a) * 2.5); g.translate(-12, -12); g.fillStyle = '#ff2d55'; g.fill(heart); g.restore()
      }
      notes = notes.filter((n) => now - n.now < 4200)
      notes.forEach((n, i) => {
        const a = (now - n.now) / 4200
        g.globalAlpha = Math.min(1, a * 14, (1 - a) * 6)
        g.font = `700 16px ${FONT}`; const w1 = g.measureText(`${n.name} `).width; g.font = `500 16px ${FONT}`; const w2 = g.measureText(n.words).width
        g.fillStyle = 'rgba(4,7,15,.78)'; g.beginPath(); g.roundRect(14, 548 - i * 42, w1 + w2 + 26, 35, 17.5); g.fill()
        text(g, n.name, 27, 571 - i * 42, 16, 700, '#ffc98a'); text(g, n.words, 27 + w1, 571 - i * 42, 16, 500)
      })
      g.globalAlpha = 1
      return c
    },
  }
}
