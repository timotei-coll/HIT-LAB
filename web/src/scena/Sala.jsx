import { useEffect, useRef, useState } from 'react'
import { makeClips } from '../hittok/clipuri.js'
import { TEXT, crowdLink, resetCrowd, startShow, watchCrowd } from '../live/live.js'
import Cod from './Cod.jsx'
import { useScreen } from './ecranViu.js'
import Legatura from './Legatura.jsx'
import { ROOM, unpack } from './zile.js'

const number = new Intl.NumberFormat('ro-RO')
const of = (n) => (n % 100 > 19 || (n && n % 100 === 0) ? 'de ' : '') // 29 de oameni, dar 3 oameni
const people = (n) => (n === 1 ? 'om din sală pe hartă' : `${of(n)}oameni din sală pe hartă`)

const BOTS = 6, EACH = 6, MORE = 3 // cati boti isi arata reteaua, catre cati oameni, si cati duc piesa mai departe

/** Botii din simulare care au trimis piesa celor mai multi, din judete diferite, si cui i-au trimis-o. */
function networks(result, countyOf) {
  const { sent } = unpack(result), used = new Set(), list = []
  for (const [from, shares] of [...sent].sort((a, b) => b[1].length - a[1].length)) {
    if (used.size >= BOTS) break
    if (used.has(countyOf(from))) continue
    used.add(countyOf(from))
    const some = shares.slice(0, EACH), to = some.map((s) => s[2])
    list.push({ from, to, days: some.map((s) => s[0]) })
    to.filter((t) => sent.has(t)).slice(0, 2).forEach((t) => { const more = sent.get(t).slice(0, MORE); list.push({ from: t, to: more.map((s) => s[2]), days: more.map((s) => s[0]) }) })
  }
  return list
}

/** Scorul din simulare si sageata: incotro ar impinge piesa reactiile salii. Scorul insusi nu se schimba. */
function Scor({ score, trend }) {
  const way = trend > 0.02 ? 1 : trend < -0.02 ? -1 : 0
  return (
    <div className="scor" data-way={way}>
      <p><strong className="cifre">{score}</strong> din 100<small>Scorul piesei</small></p>
      <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" style={{ transform: `rotate(${-65 * trend}deg)` }} aria-hidden="true"><path d="M4 20h31M27 12l8 8-8 8" /></svg>
      <p role="status">{way > 0 ? 'Poate crește' : way < 0 ? 'Poate scădea' : 'Așteaptă sala'}<small>după reacțiile voastre</small></p>
    </div>
  )
}

/** Finalul: clipurile juriului pe telefonul 3D, harta pe care se aprind oamenii din sala si codul QR in colt. */
export default function Sala({ active, warm, shown, leaving, tara, piece, sim, onNext }) {
  const [link, setLink] = useState(null), [room, setRoom] = useState([]), [count, setCount] = useState(null), [error, setError] = useState(null), [sure, setSure] = useState(false)
  const tags = useRef(null)
  const { canvas, phone, feed, sound, mute, listen } = useScreen({ active, ready: active || warm, shown, tara, piece })
  useEffect(() => { if (leaving) phone.current?.close() }, [leaving, phone])

  useEffect(() => { // linkul public poate porni mai tarziu sau se poate schimba; codul se reface singur
    if (!active) return
    let timer, on = true
    const ask = () => crowdLink().then((l) => on && setLink((old) => (old?.url === l.url && old.public === l.public ? old : l)), () => {}).finally(() => { if (on) timer = setTimeout(ask, 4000) })
    ask()
    return () => { on = false; clearTimeout(timer) }
  }, [active])

  useEffect(() => { // cateva retele din simulare, in spatele celor facute de sala
    if (!active || !shown) return
    const list = networks(sim.result, tara.countyOf)
    tara.view(ROOM, 2); tara.background(list)
    return () => tara.background(null)
  }, [active, shown, sim, tara])

  useEffect(() => { // telefoanele primesc clipul piesei de pe ecran
    if (!active) return
    const { song, title, artist } = piece
    startShow({ songId: song.song_id, start: makeClips(song)[0].start, title, artist: artist ?? '', simId: sim.id }).catch((e) => setError(`Clipul nu a ajuns pe telefoane. ${e.message}`))
  }, [active, piece, sim])

  useEffect(() => {
    if (!active) return
    const live = watchCrowd((m) => {
      if (m.type === 'state') { feed.current?.counts(m.clips); setRoom(m.people); setCount(m); m.people.forEach((p) => tara.person(p.agent_id)) }
      if (m.type === 'join') { setRoom((all) => (all.some((p) => p.id === m.person.id) ? all : [...all, m.person])); if (m.person.reached === 0 && !known.has(m.person.id)) feed.current?.react(m.person.nickname, 'a intrat pe hartă'); known.add(m.person.id); tara.person(m.person.agent_id) }
      if (m.type === 'action') { setCount(m); feed.current?.counts(m.clips); if (TEXT[m.action]) feed.current?.react(m.person.nickname, TEXT[m.action], m.action); tara.crowd(m) }
      if (m.type === 'reset') { setRoom([]); setCount(null); feed.current?.counts(null); feed.current?.quiet(); known.clear(); tara.leave(); tara.calm(); tara.dim(0.16, 0.5) }
    }), known = new Set()
    return () => { live.close(); tara.leave(); tara.calm(); tara.states(null) }
  }, [active, tara, feed])

  useEffect(() => { // poreclele stau langa luminile lor si nu se calca una pe alta
    if (!active || !room.length) return
    let frame
    const draw = () => {
      frame = requestAnimationFrame(draw)
      const put = []
      const all = [...tags.current.children].map((el, i) => ({ el, w: el.offsetWidth, h: el.offsetHeight, ...tara.screen(room[i]?.agent_id ?? 0) })).sort((a, b) => a.y - b.y)
      for (const a of all) {
        const left = a.x + a.w + 30 > innerWidth, x = left ? a.x - a.w - 20 : a.x + 20
        let y = a.y - a.h / 2
        for (const b of put) if (x < b.x + b.w && x + a.w > b.x && y < b.y + b.h && y + a.h > b.y) y = b.y + b.h + 2
        put.push({ x, y, w: a.w, h: a.h })
        a.el.style.transform = `translate(${x}px, ${y}px)`
      }
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [active, room, tara])

  const empty = () => { if (!sure) return setSure(true); setSure(false); resetCrowd().catch((e) => setError(e.message)) }
  return (
    <div className="sala" data-on={(shown && !leaving) || undefined}>
      <div className="porecle" ref={tags} aria-hidden="true">{room.map((p) => <span key={p.id}>{p.nickname}</span>)}</div>
      <canvas ref={canvas} className="telefon" role="img" aria-label="Clipurile pe care le primește juriul pe telefon" />
      <header>
        <h1>Acum e rândul vostru</h1>
        <p>{link?.public ? 'Scanează codul din colț și lumina ta de aur apare pe hartă.' : 'Codul pentru telefoane se pregătește.'}</p>
      </header>
      {shown && !leaving && link?.public && <Cod key={link.url} url={link.url} tara={tara} />}
      <Legatura on={shown && !leaving} tara={tara} simId={sim.id} room={room} />
      <footer>
        <p className="cati-oameni"><strong className="cifre" key={room.length}>{number.format(room.length)}</strong><span>{people(room.length)}{count?.reached > 0 && <><br />Au dus piesa la {number.format(count.reached)} {count.reached === 1 ? 'ascultător simulat' : `${of(count.reached)}ascultători simulați`}</>}</span></p>
        <Scor score={sim.result.summary.hit_score} trend={count?.trend ?? 0} />
        <div className="prezentator">
          <p className="cine"><span data-voi>Voi și cui i-ați trimis piesa</span><span>Câțiva ascultători simulați</span></p>
          {error && <p role="alert">{error}</p>}
          {link && !link.public && <p role="status">Codul QR apare când pornește linkul public.</p>}
          <button type="button" onClick={listen}>{mute ? 'Sunetul nu a pornit' : sound ? 'Oprește sunetul' : 'Pornește sunetul'}</button>
          <button type="button" onClick={onNext}>Vezi câștigătorul</button>
          {room.length > 0 && <button type="button" onClick={empty} onBlur={() => setSure(false)}>{sure ? 'Sigur? Apasă încă o dată' : 'Golește sala'}</button>}
        </div>
      </footer>
    </div>
  )
}
