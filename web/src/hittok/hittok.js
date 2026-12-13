// Telefonul HitTok: cele 3 clipuri, cu swipe, like, comentarii, repost si trimitere.
//   import './hittok.css'
//   const tok = mountHitTok(element, { title, artist, analysis, audioUrl, onAction })
//   onAction({ action, clip, points, ... })  action: like, unlike, comment, save, unsave, repost, unrepost,
//                                            share, unshare, skip, follow, unfollow, dislike
//   tok.destroy()  cand pagina se inchide
// `cut: true` inseamna ca audioUrl contine doar bucata clipului, nu piesa intreaga.
import { clamp, ease } from './personaje.js'
import { drawClip, makeClips } from './clipuri.js'

const POINTS = { share: 3, repost: 3, save: 1, like: 1, comment: 1, skip: -2, dislike: -3 } // propunerea noastra, nu date reale
const SECONDS = 15, COLORS = ['#e0518a', '#3b7ddd', '#1f9d82', '#d9822b', '#7a5af5', '#c2453d']
const svg = (size, body, box = 24) => `<svg width="${size}" height="${size}" viewBox="0 0 ${box} ${box}" fill="none" aria-hidden="true">${body}</svg>`
const line = 'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'
export const HEART = 'M12 21C5 16 1.5 12.3 1.5 8A5.6 5.6 0 0 1 7 2.4c2 0 3.8 1 5 2.8 1.2-1.8 3-2.8 5-2.8A5.6 5.6 0 0 1 22.5 8c0 4.3-3.5 8-10.5 13Z'
const SHARE = 'M13.5 3.5 22.5 11.5 13.5 19.5v-5C8 14.3 4.5 16 1.5 20c.5-7 4.5-11.5 12-12Z'
export const ICON = {
  heart: svg(35, `<path d="${HEART}"/>`),
  comment: svg(35, '<path fill="#fff" fill-rule="evenodd" d="M12 2.5c6 0 10.5 3.7 10.5 8.6 0 4.6-4 8-9.3 8.5L9 22.5v-3.2c-4.5-1-7.5-4.2-7.5-8.2C1.5 6.2 6 2.5 12 2.5ZM7.3 12.7a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm4.7 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm4.7 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z"/>'),
  save: svg(33, '<path fill="#fff" d="M6 2.5h12A1.5 1.5 0 0 1 19.5 4v18L12 17.3 4.5 22V4A1.5 1.5 0 0 1 6 2.5Z"/>'),
  share: svg(35, `<path fill="#fff" d="${SHARE}"/>`),
  repost: svg(25, `<path ${line} d="m16 3 4 4-4 4M20 7H8a4 4 0 0 0-4 4v1M8 21l-4-4 4-4M4 17h12a4 4 0 0 0 4-4v-1"/>`),
  dislike: svg(25, `<path ${line} d="${HEART}M10.5 5.5 9 10l4.5 2-2.5 5"/>`),
  note: svg(14, `<path fill="#fff" d="M9 17.5a3.5 3.5 0 1 1-2-3.2V3l13-2v13.5a3.5 3.5 0 1 1-2-3.2V6L9 7.4Z"/>`),
  search: svg(23, `<g ${line} stroke-width="2.4"><circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/></g>`),
  home: svg(25, '<path fill="currentColor" d="m12 2.5 9.5 8V21a1 1 0 0 1-1 1H15v-6H9v6H3.5a1 1 0 0 1-1-1V10.5Z"/>'),
  friends: svg(25, `<path ${line} d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21c0-4 3-6.5 7-6.5s7 2.5 7 6.5M16 3.5a4 4 0 0 1 0 7M18.5 15c2.2.9 3.5 3 3.5 6"/>`),
  inbox: svg(25, `<path ${line} d="M4 3h16a1.5 1.5 0 0 1 1.5 1.5v12A1.5 1.5 0 0 1 20 18h-5l-3 3.5L9 18H4a1.5 1.5 0 0 1-1.5-1.5v-12A1.5 1.5 0 0 1 4 3ZM8 10.5h8"/>`),
  me: svg(25, `<path ${line} d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM3.5 21.5c0-4 3.5-6.5 8.5-6.5s8.5 2.5 8.5 6.5"/>`),
}
export const STATUS = `<svg width="78" height="14" viewBox="0 0 78 14" aria-hidden="true"><g fill="#fff"><rect y="8" width="3.2" height="5" rx="1"/><rect x="5" y="5.5" width="3.2" height="7.5" rx="1"/><rect x="10" y="3" width="3.2" height="10" rx="1"/><rect x="15" y=".5" width="3.2" height="12.5" rx="1"/>
<path d="M32 2.2c2.7 0 5.1 1 6.9 2.7l1.3-1.4A11.9 11.9 0 0 0 32 .3c-3.2 0-6 1.2-8.2 3.2l1.3 1.4A10 10 0 0 1 32 2.2Zm0 4.3c1.5 0 2.9.6 4 1.5l1.3-1.4A7.9 7.9 0 0 0 32 4.6c-2 0-3.9.7-5.3 2L28 8a5.9 5.9 0 0 1 4-1.5Zm2.5 3.1a3.8 3.8 0 0 0-5 0L32 12.7Z"/>
<rect x="49.5" y="2.7" width="19" height="8.6" rx="2.3"/><path d="M74 5v4c.9-.3 1.5-1.1 1.5-2S74.9 5.3 74 5Z" opacity=".5"/></g><rect x="47.5" y=".7" width="25" height="12.6" rx="4" fill="none" stroke="#fff" opacity=".45"/></svg>`

// Personaje inventate. Cifrele sunt de exemplu, pana vin cele din simulare (vezi `posts`).
const FRIENDS = ['andra.mov', 'tudor_22', 'ioana.pe.repeat', 'vladutz', 'mara.z', 'radu.bass']
const POSTS = {
  dance: { user: 'ana.danseaza', age: 19, city: 'Cluj-Napoca', tag: 'cine o face cu mine? #refren #dans', likes: 1204, saves: 187, shares: 342,
    comments: [['tudor_22', 'am dat replay de 6 ori doar pentru refren'], ['mara.z', 'o învăț până vineri, promit'], ['radu.bass', 'începutul e cam lung, dar refrenul salvează tot']] },
  story: { user: 'mira.noaptea', age: 22, city: 'Iași', tag: 'fiecare are o seară din asta #pov', likes: 968, saves: 254, shares: 411,
    comments: [['ioana.pe.repeat', 'de ce mă simt observată'], ['andra.mov', 'i-am trimis-o cui trebuia'], ['vladutz', 'nu e genul meu, dar o mai las o dată']] },
  joke: { user: 'vlad.la.drum', age: 24, city: 'București', tag: 'etichetează prietenul care face așa', likes: 1530, saves: 96, shares: 620,
    comments: [['vladutz', 'sunt eu, nu comentez'], ['mara.z', 'prietenul meu la fiecare piesă nouă'], ['tudor_22', 'am râs singur în cameră']] },
}

/** Postarea unui clip: cine, text, cifre. */
export const postOf = (c) => ({ ...POSTS[c.kind], ...(c.tag ? { tag: c.tag, comments: c.comments ?? [] } : {}) })
export const num = (n) => n >= 10000 ? (n / 1000).toFixed(1).replace('.', ',') + 'K' : String(n)
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e }
const colorOf = (name) => COLORS[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % COLORS.length]
const dot = (name) => { const d = el('span', 'ht-dot', name[0].toUpperCase()); d.style.background = colorOf(name); return d }

export function mountHitTok(root, { title, artist = '', analysis, audioUrl, cut = false, posts = {}, me = 'tu', onAction = () => {}, onSwipe = () => {} }) {
  const clips = makeClips(analysis), box = el('div', 'ht-case'), ht = el('div', 'ht paused')
  const state = clips.map((c) => {
    const own = c.tag ? { tag: c.tag, comments: c.comments.map((text, i) => [FRIENDS[(i * 2 + c.seed) % FRIENDS.length], text]) } : {}, p = { ...POSTS[c.kind], ...own, ...posts[c.kind] }
    return { ...p, comments: p.comments.slice(), liked: false, saved: false, reposted: false, followed: false, disliked: false, sent: new Set(), seen: false }
  })
  const song = [title, artist].filter(Boolean).join(' · ')
  ht.innerHTML = `<div class="ht-feed"></div><div class="ht-status"><time></time><span>${STATUS}</span></div><div class="ht-island"></div>
    <div class="ht-tabs" aria-hidden="true"><span>Urmărești</span><b>Pentru tine</b>${ICON.search}</div>
    <div class="ht-time"><i></i></div>
    <div class="ht-nav" aria-hidden="true"><span class="on">${ICON.home}Acasă</span><span>${ICON.friends}Prieteni</span><span class="ht-new">+</span><span>${ICON.inbox}Mesaje</span><span>${ICON.me}Profil</span></div>
    <div class="ht-shade"></div>
    <section class="ht-sheet talk" role="dialog" aria-label="Comentarii"><h2></h2><button class="ht-x" aria-label="Închide">✕</button><p class="ht-made">Comentariile de la început sunt generate cu AI</p><div class="ht-list"></div>
      <form class="ht-write"><input maxlength="120" placeholder="Adaugă un comentariu…" aria-label="Comentariul tău"><button>Trimite</button></form></section>
    <section class="ht-sheet share" role="dialog" aria-label="Trimite clipul"><h2>Trimite către</h2><button class="ht-x" aria-label="Închide">✕</button><div class="ht-people"></div>
      <div class="ht-more"><button class="re"><span>${ICON.repost}</span><em style="font-style:normal"></em></button><button class="no"><span>${ICON.dislike}</span>Nu mă interesează</button></div></section>
    <div class="ht-toast" role="status"></div><div class="ht-home"></div>
    <button class="ht-start">${svg(64, '<path fill="#fff" d="M7 3.5v17l14-8.5Z"/>')}Atinge ca să pornești</button>`
  box.append(ht)
  root.append(box)
  const $ = (q) => ht.querySelector(q), feed = $('.ht-feed'), audio = new Audio(audioUrl)
  audio.preload = 'auto'

  const views = clips.map((c, k) => {
    const s = state[k], v = el('article', 'ht-clip')
    v.innerHTML = `<canvas></canvas><div class="ht-rail">
      <button class="ht-follow" aria-pressed="false" aria-label="Urmărește"><span class="ht-face"></span><span class="ht-plus">+</span></button>
      <button class="ht-like" aria-pressed="false" aria-label="Îmi place">${ICON.heart}<span></span></button>
      <button class="ht-talk" aria-label="Comentarii">${ICON.comment}<span></span></button>
      <button class="ht-save" aria-pressed="false" aria-label="Salvează">${ICON.save}<span></span></button>
      <button class="ht-send" aria-label="Trimite sau repostează">${ICON.share}<span></span></button><div class="ht-disc"></div></div>
      <div class="ht-text"><span class="ht-ai">Generat cu AI</span><span class="ht-again">Ai repostat</span><b></b><span class="tag"></span><small></small><div class="ht-song">${ICON.note}<div><i></i></div></div></div>
      <div class="ht-pause">${svg(72, '<path fill="#fff" d="M7 3.5v17l14-8.5Z"/>')}</div>`
    const q = (x) => v.querySelector(x)
    q('.ht-face').textContent = s.user[0].toUpperCase()
    q('.ht-face').style.background = colorOf(s.user)
    q('.ht-disc').style.setProperty('--c', colorOf(title || 'a'))
    q('.ht-text b').textContent = s.user
    q('.tag').textContent = s.tag
    q('small').textContent = `${s.age} ani, ${s.city}. Personaj virtual, clip generat`
    q('.ht-song i').textContent = `${song}      ${song}      `.replace(/ /g, ' ')
    q('.ht-follow').onclick = () => toggle('followed', 'follow', 'unfollow')
    q('.ht-like').onclick = () => toggle('liked', 'like', 'unlike')
    q('.ht-save').onclick = () => toggle('saved', 'save', 'unsave')
    q('.ht-talk').onclick = () => openSheet('talk')
    q('.ht-send').onclick = () => openSheet('share')
    feed.append(v)
    return { v, q, canvas: q('canvas'), t: 0 }
  })

  let at = 0, pos = 0, from = null, anim = null, tapTimer = 0, toastTimer = 0, frame = 0, alive = true
  const undo = { unlike: 'like', unsave: 'save', unrepost: 'repost', unshare: 'share' }
  const base = () => (cut ? 0 : clips[at].start)
  const now = () => clamp(audio.currentTime - base(), 0, SECONDS)

  function act(action, extra = {}) {
    const points = POINTS[action] ?? (undo[action] ? -POINTS[undo[action]] : 0)
    onAction({ action, clip: clips[at].kind, user: state[at].user, points, ...extra })
  }
  function toggle(key, yes, no) {
    const s = state[at]
    s[key] = !s[key]
    act(s[key] ? yes : no)
    paint()
  }
  function toast(text) {
    const b = $('.ht-toast')
    b.textContent = text; b.classList.add('on')
    clearTimeout(toastTimer); toastTimer = setTimeout(() => b.classList.remove('on'), 1700)
  }
  function paint() {
    views.forEach(({ q }, k) => {
      const s = state[k], set = (sel, on) => q(sel).setAttribute('aria-pressed', on)
      set('.ht-like', s.liked); set('.ht-save', s.saved); set('.ht-follow', s.followed)
      q('.ht-plus').textContent = s.followed ? '✓' : '+'
      q('.ht-like span').textContent = num(s.likes + s.liked)
      q('.ht-talk span').textContent = num(s.comments.length)
      q('.ht-save span').textContent = num(s.saves + s.saved)
      q('.ht-send span').textContent = num(s.shares + s.sent.size + s.reposted)
      q('.ht-again').classList.toggle('on', s.reposted)
    })
    const s = state[at]
    $('.talk h2').textContent = `${s.comments.length} comentarii`
    $('.ht-list').replaceChildren(...s.comments.map(([who, text]) => { const d = el('div'); d.append(dot(who), el('small', '', who), el('p', '', text)); return d }))
    $('.ht-people').replaceChildren(...FRIENDS.map((who) => {
      const b = el('button'), on = s.sent.has(who)
      b.setAttribute('aria-pressed', on)
      b.append(dot(who), el('small', '', on ? 'Trimis' : who))
      b.onclick = () => { const left = $('.ht-people').scrollLeft; on ? s.sent.delete(who) : s.sent.add(who); act(on ? 'unshare' : 'share', { to: who }); if (!on) toast(`Trimis către ${who}`); paint(); $('.ht-people').scrollLeft = left }
      return b
    }))
    $('.re').setAttribute('aria-pressed', s.reposted)
    $('.re em').textContent = s.reposted ? 'Anulează repostarea' : 'Repostează'
  }
  function openSheet(name) { paint(); $(`.${name}`).classList.add('on'); $('.ht-shade').classList.add('on') }
  function closeSheet() { for (const e of ht.querySelectorAll('.ht-sheet, .ht-shade')) e.classList.remove('on') }
  const open = () => !!$('.ht-sheet.on')

  function play() { audio.play().then(() => ht.classList.remove('paused'), () => {}) }
  function pause() { audio.pause(); ht.classList.add('paused') }
  function go(step, quiet) {
    if (!quiet && !state[at].seen && now() < clips[at].hit) act('skip', { second: +now().toFixed(1) })
    views[at].t = now()
    const prev = at
    at = (at + step + clips.length) % clips.length
    pos = ((pos - step + 1.5 * clips.length) % clips.length) - 0.5 * clips.length // pos e fata de clipul curent
    anim = { from: pos, start: performance.now() }
    audio.currentTime = base(); views[at].t = 0
    onSwipe({ from: clips[prev].kind, to: clips[at].kind, step })
    play(); paint()
  }

  const heart = (x, y) => {
    const h = el('div', 'ht-heart')
    h.innerHTML = svg(96, `<path fill="#ff2d55" d="${HEART}"/>`)
    h.style.cssText = `left:${x}px;top:${y}px;--r:${Math.random() * 40 - 20}deg`
    feed.append(h); setTimeout(() => h.remove(), 800)
  }
  const size = () => feed.getBoundingClientRect()
  feed.onpointerdown = (e) => { if (!e.target.closest('button')) { from = { y: e.clientY, time: performance.now() }; anim = null; feed.setPointerCapture(e.pointerId) } }
  feed.onpointermove = (e) => { if (from) pos = -(e.clientY - from.y) / size().height }
  feed.onpointercancel = () => { from = null; anim = { from: pos, start: performance.now() } }
  feed.onpointerup = (e) => {
    if (!from) return
    const dy = e.clientY - from.y, fast = Math.abs(dy) / Math.max(1, performance.now() - from.time) > 0.45, r = size()
    from = null
    if (Math.abs(dy) > r.height * 0.18 || (fast && Math.abs(dy) > 24)) return go(dy < 0 ? 1 : -1)
    anim = { from: pos, start: performance.now() }
    if (Math.abs(dy) > 8) return
    if (tapTimer) { // dublu: like, ca pe telefon
      clearTimeout(tapTimer); tapTimer = 0
      heart(((e.clientX - r.left) / r.width) * feed.clientWidth, ((e.clientY - r.top) / r.height) * feed.clientHeight)
      if (!state[at].liked) toggle('liked', 'like')
    } else tapTimer = setTimeout(() => { tapTimer = 0; audio.paused ? play() : pause() }, 260)
  }
  let wheel = 0
  feed.onwheel = (e) => { e.preventDefault(); const t = performance.now(); if (Math.abs(e.deltaY) > 20 && t - wheel > 650) { wheel = t; go(Math.sign(e.deltaY)) } }
  const keys = (e) => {
    if (e.key === 'Escape') return closeSheet()
    if (open() || e.target.closest?.('input')) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); go(e.key === 'ArrowDown' ? 1 : -1) }
  }
  addEventListener('keydown', keys)
  $('.ht-start').onclick = () => { $('.ht-start').remove(); audio.currentTime = base(); play() }
  $('.ht-shade').onclick = closeSheet
  for (const x of ht.querySelectorAll('.ht-x')) x.onclick = closeSheet
  $('.re').onclick = () => { toggle('reposted', 'repost', 'unrepost'); toast(state[at].reposted ? 'Ai repostat clipul' : 'Repostare anulată'); closeSheet() }
  $('.no').onclick = () => { if (!state[at].disliked) { state[at].disliked = true; act('dislike') } toast('Vei vedea mai puține clipuri ca acesta'); closeSheet(); go(1, true) }
  $('.ht-write').onsubmit = (e) => {
    e.preventDefault()
    const input = $('.ht-write input'), text = input.value.trim()
    if (!text) return
    state[at].comments.unshift([me, text]); input.value = ''
    act('comment', { text }); paint(); $('.ht-list').scrollTop = 0
  }

  function fit() { box.style.zoom = Math.min(1, (root.clientHeight || innerHeight) / 892) }
  function tick(time) {
    if (!alive) return
    frame = requestAnimationFrame(tick)
    if (anim) { const k = ease((time - anim.start) / 280); pos = anim.from * (1 - k); if (k >= 1) { anim = null; pos = 0 } }
    const t = now()
    if (t >= clips[at].hit + 1) state[at].seen = true
    if (t >= Math.min(SECONDS, clips[at].end - clips[at].start) - 0.05) { audio.currentTime = base(); if (!audio.paused) play() }
    views[at].t = t
    const r = size(), dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(r.width * dpr), h = Math.round(r.height * dpr), n = clips.length
    views.forEach((o, k) => {
      let off = (((k - at - pos) % n) + n) % n
      if (off > n / 2) off -= n
      o.v.style.transform = `translateY(${off * 100}%)`
      o.v.style.visibility = Math.abs(off) < 1 ? 'visible' : 'hidden'
      if (Math.abs(off) >= 1 || !w) return
      if (o.canvas.width !== w || o.canvas.height !== h) { o.canvas.width = w; o.canvas.height = h }
      drawClip(o.canvas.getContext('2d'), w, h, clips[k], o.t)
    })
    $('.ht-time i').style.transform = `scaleX(${t / SECONDS})`
    $('time').textContent = new Date().toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })
  }
  addEventListener('resize', fit)
  fit(); paint(); frame = requestAnimationFrame(tick)
  return {
    say: toast, // un mesaj scurt peste clip, de exemplu „Ai dus piesa la 14 oameni”
    destroy() { alive = false; cancelAnimationFrame(frame); audio.pause(); removeEventListener('resize', fit); removeEventListener('keydown', keys); box.remove() },
  }
}
