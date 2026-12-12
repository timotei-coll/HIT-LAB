// Legatura live dintre telefoanele din sala si ecranul mare. Explicatii: README.md.

async function json(url, options) {
  const r = await fetch(url, options), body = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(body.detail?.message || 'Serverul nu răspunde. Mai încearcă o dată.'), { code: body.detail?.code, status: r.status })
  return body
}
const post = (url, body) => json(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) })

// Se reconecteaza singur: telefoanele adorm si netul din sala pica.
function connect(query, onMessage, onClose) {
  let ws, timer, closed = false, wait = 500
  const open = async () => {
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/crowd${query()}`
    ws = new WebSocket(url)
    ws.onopen = () => { wait = 500 }
    ws.onmessage = (e) => onMessage(JSON.parse(e.data))
    ws.onclose = async (e) => {
      if (closed) return
      try { await onClose?.(e.code) } catch { /* incercam iar mai jos */ }
      if (closed) return
      timer = setTimeout(open, wait)
      wait = Math.min(wait * 2, 5000)
    }
  }
  open()
  const wake = () => { if (!closed && document.visibilityState === 'visible' && ws.readyState === 3) { clearTimeout(timer); wait = 500; open() } }
  document.addEventListener('visibilitychange', wake)
  return {
    send: (m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); return ws.readyState === 1 },
    close: () => { closed = true; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); ws.close() },
  }
}

const KEY = 'hitlab-crowd'
// Telefonul isi tine minte punctul. Cu ?proba in adresa, fiecare tab e alt om, ca sa poti incerca mai multi pe un laptop.
export const box = /[?&](proba|tel)\b/.test(location.search) ? sessionStorage : localStorage
const saved = () => { try { return JSON.parse(box.getItem(KEY)) } catch { return null } }
const keep = (me) => { try { box.setItem(KEY, JSON.stringify(me)) } catch { /* fara memorie merge la fel */ } }

/** Telefonul. Dupa chestionar: joinCrowd({ nickname, profile }). Serverul alege botul care ii seamana. Arunca eroare daca porecla nu e buna. */
export async function joinCrowd({ nickname, agentId = null, profile = null, onShow = () => {}, onReach = () => {}, onReset = () => {} }) {
  let me = saved(), reached = 0
  const enter = async () => {
    me = { asked: nickname, askedAgent: agentId, ...await post('/api/crowd/join', { nickname, agent_id: agentId, profile }) }
    keep(me); reached = 0
  }
  if (!me || me.asked !== nickname || me.askedAgent !== agentId) await enter() // la refresh ramane acelasi punct
  const line = connect(() => `?token=${encodeURIComponent(me.token)}`, (m) => {
    if (m.type === 'show') reached = 0
    if (m.type === 'show' || (m.type === 'state' && m.show)) onShow()
    else if (m.type === 'reset') { box.removeItem(KEY); onReset() }
    else if (m.type === 'you') reached = m.person.reached
    else if (m.type === 'action' && m.person.agent_id === me.agent_id && m.person.reached > reached) onReach(reached = m.person.reached)
  }, (code) => (code === 4404 ? enter() : null)) // serverul a fost repornit: intra din nou
  return {
    get nickname() { return me.nickname },
    get agentId() { return me.agent_id },
    get id() { return me.id },
    get token() { return me.token },
    get reached() { return reached },
    leave: () => { line.close(); box.removeItem(KEY) },
    onAction: (e) => line.send({ action: e.action, clip: e.clip, to: e.to }), // textul comentariilor nu pleaca de pe telefon
    close: line.close,
  }
}

/** Raspunsul la un fragment din chestionar. */
export const sendVote = (body) => post('/api/crowd/vote', body)

/** Adresa din codul QR. */
export const crowdLink = () => json('/api/crowd/link')

/** Ecranul mare. Primeste tot ce face sala: state, join, action, show, reset. */
export const watchCrowd = (onEvent) => connect(() => '', onEvent)

/** Ecranul mare alege piesa. `start` = makeClips(analysis)[0].start. Merge doar de pe laptopul cu serverul. */
export const startShow = ({ songId, start, title, artist, simId }) => post('/api/crowd/show', { song_id: songId, start, title, artist, sim_id: simId })
export const resetCrowd = () => post('/api/crowd/reset')

/** Piesa aleasa, gata de pus in HitTok: { title, artist, analysis, audioUrl, cut }. */
export async function loadShow() {
  const [show, sound] = await Promise.all([json('/api/crowd/show'), fetch('/api/crowd/clip.mp3')])
  if (!sound.ok) throw new Error('Sunetul clipului nu s-a încărcat.')
  return { ...show, audioUrl: URL.createObjectURL(await sound.blob()), cut: true }
}

export const TEXT = {
  like: 'a dat like', repost: 'a repostat', share: 'a trimis prietenilor', save: 'a salvat', comment: 'a comentat', skip: 'a dat skip', dislike: 'nu e interesat',
}
