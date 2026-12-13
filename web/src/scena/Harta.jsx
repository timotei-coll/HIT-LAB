import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getPerson } from '../producer/api.js'
import { clock, COUNTIES, GENRES, PLATFORMS } from '../producer/options.js'
import Discutie from './Discutie.jsx'
import { player } from './player.js'
import { ABOVE, unpack } from './zile.js'

// Cele 30 de zile pe harta: sus Romania, jos omul pe care ai dat click, cu povestea lui si discutia.
const DAY = 480, FIRST = 1000 // milisecunde pentru o zi; prima derulare e mai lenta, ca sa se vada tot
const NAMES = ['N-a auzit-o', 'A dat skip', 'A ascultat-o', 'O iubește']
const MANY = ['n-au auzit-o încă', 'i-au dat skip', 'au ascultat-o', 'o iubesc']
const WHY = { intro_too_long: 'intro-ul i s-a părut prea lung', low_energy: 'i s-a părut că are prea puțină energie', not_my_genre: 'nu e muzica pe care o ascultă', too_repetitive: 'i s-a părut că se repetă prea mult' }
const number = new Intl.NumberFormat('ro-RO')
const of = (n) => (n % 100 === 0 || n % 100 > 19 ? 'de ' : '') // 29 de prieteni, dar 3 prieteni

function Wave({ song, state, second }) { // piesa, luminata pana unde a ascultat-o omul
  const bars = useMemo(() => {
    const n = 76, e = song.energy ?? [], top = Math.max(0.01, ...e)
    return Array.from({ length: n }, (_, i) => Math.max(0.06, (e[Math.floor(i / n * e.length)] ?? 0.3) / top))
  }, [song])
  const line = useRef(null), until = state === 0 ? 0 : second ?? song.duration
  useEffect(() => {
    let frame
    const draw = () => { frame = requestAnimationFrame(draw); if (!line.current) return; const on = !player.el.paused; line.current.style.opacity = on ? 1 : 0; if (on) line.current.style.left = `${player.el.currentTime / song.duration * 100}%` }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [song])
  return (
    <div className="ascultat" data-state={state} role="img" aria-label={state === 0 ? 'Nu a auzit piesa' : `A ascultat până la ${clock(until)} din ${clock(song.duration)}`}>
      {bars.map((h, i) => <i key={i} data-on={(i + 0.5) / bars.length * song.duration < until || undefined} style={{ height: `${h * 100}%`, transitionDelay: `${i * 9}ms` }} />)}
      {second != null && <b style={{ left: `${second / song.duration * 100}%` }} data-side={second / song.duration > 0.75 ? 'stanga' : undefined}><span>skip la {clock(second)}</span></b>}
      <u ref={line} />
    </div>
  )
}

const Link = ({ p, onPick }) => <button type="button" className="nume" onClick={() => onPick(p.id)}>{p.name}</button>

export default function Harta({ active, shown, tara, piece, sim, onNext }) {
  const { song } = piece, data = useMemo(() => unpack(sim.result), [sim])
  const [day, setDay] = useState(0), [playing, setPlaying] = useState(false), [only, setOnly] = useState(null), [pace, setPace] = useState(FIRST)
  const [id, setId] = useState(data.star), [close, setClose] = useState(false), [found, setFound] = useState(null), [error, setError] = useState(null), [busy, setBusy] = useState(false)
  const [memory] = useState(() => new Map()), people = useRef(new Map()), hover = useRef(-1)
  const ring = useRef(null), spot = useRef(null), wire = useRef(null), tip = useRef(null), panel = useRef(null), talk = useRef(null), story = useRef(null), stop = useRef(0)
  const now = data.counts[day], final = data.days.at(-1)

  // ---- zilele
  useEffect(() => { // pornesc singure cand pagina se vede
    if (!active || !shown) return
    const t = setTimeout(() => setPlaying(true), 1400)
    return () => { clearTimeout(t); setPlaying(false) }
  }, [active, shown])
  useEffect(() => {
    if (!playing || !shown) return
    const t = setTimeout(() => {
      if (day >= 30) { setPace(DAY); return setPlaying(false) }
      for (const [, from, to] of (data.byDay.get(day + 1) ?? []).slice(0, 7)) tara.send(from, to, pace / 1000)
      setDay(day + 1)
    }, pace)
    return () => clearTimeout(t)
  }, [playing, shown, day, data, tara, pace])
  useEffect(() => {
    if (!active || !shown) return // cat camera e in alt film, zilele nu mai ating harta
    tara.states(only == null ? data.days[day] : Array.from(data.days[day], (s) => (s === only ? s : -2)))
  }, [active, shown, day, only, data, tara])
  useEffect(() => { if (active) return () => { tara.calm(); tara.states(null); player.pause(); clearInterval(stop.current) } }, [active, tara])

  // ---- omul ales
  const load = useCallback(async (i) => {
    if (!people.current.has(i)) people.current.set(i, await getPerson(i, sim.id))
    return people.current.get(i)
  }, [sim.id])
  useEffect(() => {
    let alive = true
    const sent = (data.sent.get(id) ?? []).map((s) => [s[2], s[0]])
    load(id).then(async (who) => {
      const [from, ...to] = await Promise.all([who.heard_from == null ? null : load(who.heard_from), ...sent.map(([i]) => load(i))])
      if (alive) { setFound({ who, from, to: to.map((p, k) => ({ ...p, day: sent[k][1] })) }); setError(null) }
    }).catch((e) => { if (alive) setError(e.message) })
    return () => { alive = false }
  }, [id, load, data])

  const choose = useCallback((i) => { // camera zboara la el, apoi se vede pe unde a venit si pe unde a plecat piesa
    hover.current = -1; setId(i); setClose(true); setPlaying(false); player.pause(); clearInterval(stop.current)
    tara.calm(); tara.dim(0.2, 0.8); tara.view({ agent: i, far: 2.3, pitch: 42 }, 2)
    const from = data.from(i), to = data.sent.get(i) ?? []
    setTimeout(() => { if (from != null) tara.send(from, i, 1.1); setTimeout(() => { for (const s of to) tara.send(i, s[2], 1.6) }, from != null ? 1100 : 0) }, 900)
  }, [tara, data])
  const back = () => { setClose(false); tara.calm(); tara.dim(0.2, 0.8); tara.view(ABOVE, 1.8) }
  const other = () => { let i; do { i = Math.floor(Math.random() * final.length) } while (i === id || !final[i]); choose(i) }

  // ---- inelul din jurul lui si firul pana la poveste
  useEffect(() => {
    if (!active) return
    let frame
    const place = (el, i) => {
      const p = i < 0 ? null : tara.screen(i), ok = p?.seen && p.x > 0 && p.x < innerWidth && p.y > 0 && p.y < panel.current.getBoundingClientRect().top
      el.style.opacity = ok ? 1 : 0
      if (ok) el.style.transform = `translate(${p.x}px, ${p.y}px)`
      return ok ? p : null
    }
    const draw = () => {
      frame = requestAnimationFrame(draw)
      place(spot.current, hover.current)
      const p = place(ring.current, id), end = (busy ? talk.current : story.current)?.getBoundingClientRect()
      wire.current.style.opacity = p && end ? 1 : 0
      if (p && end) { const x = end.left + (busy ? 60 : 44), y = end.top - 2; wire.current.setAttribute('d', `M${p.x} ${p.y + 15} C${p.x} ${(p.y + y) / 2 + 40} ${x} ${(p.y + y) / 2} ${x} ${y}`) }
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [active, id, busy, tara])

  const near = (e) => tara.pick(e.clientX, e.clientY, (i) => (only == null ? (data.days[day][i] ? 0.5 : 1) : data.days[day][i] === only ? 1 : Infinity))
  const over = (e) => {
    const i = hover.current = near(e)
    e.currentTarget.style.cursor = i < 0 ? '' : 'pointer'
    if (i >= 0) tip.current.textContent = `${NAMES[data.days[day][i]]}, ${COUNTIES[tara.countyOf(i)]}`
  }

  function hear() { // ce a auzit el: ultimele secunde dinainte de skip, sau refrenul
    clearInterval(stop.current)
    if (!player.el.paused) return player.pause()
    const s = who.skip_second, [from, to] = s != null ? [Math.max(0, s - 8), s] : [song.chorus?.start ?? 0, song.chorus?.end ?? 20]
    player.seek(from); player.play()
    stop.current = setInterval(() => { if (player.el.currentTime >= to || player.el.paused) { clearInterval(stop.current); player.pause(s != null ? 0.04 : 0.8) } }, 40)
  }

  const who = found?.who, best = Math.max(1, 10000 - data.counts[30][0])
  const home = useMemo(() => { // ce s-a intamplat in judetul lui
    if (!who) return null
    let all = 0, heard = 0, loved = 0, someone = -1
    for (let i = 0; i < final.length; i++) if (tara.countyOf(i) === who.county) { all++; if (final[i]) { heard++; if (final[i] === 3) { loved++; someone = i } else if (someone < 0) someone = i } }
    return { all, heard, loved, someone }
  }, [who, final, tara])
  const friends = who ? who.friends.map((f) => [f, data.days[day][f]]).sort((a, b) => b[1] - a[1]) : []
  const told = friends.filter(([, s]) => s).length
  const knew = who ? who.friends.filter((f) => final[f]).length : 0
  return (
    <div className="harta" data-on={shown || undefined}>
      <div className="cer" onPointerMove={over} onPointerLeave={() => { hover.current = -1 }} onClick={(e) => { const i = near(e); if (i >= 0) choose(i) }} />
      <svg className="fir" aria-hidden="true"><path ref={wire} data-busy={busy || undefined} /></svg>
      <div className="inel" ref={ring} aria-hidden="true" data-state={data.days[day][id]}><i /></div>
      <div className="inel mic" ref={spot} aria-hidden="true"><i /><span ref={tip} /></div>

      <div className="zile">
        <h1><span className="cifre">{day ? `Ziua ${day}` : 'Ziua 0'}</span></h1>
        <p>{piece.title}, trimisă întâi către {sim.who}</p>
        <ul>
          {[3, 2, 1, 0].map((s) => (
            <li key={s}><button type="button" data-state={s} aria-pressed={only === s} onClick={() => setOnly(only === s ? null : s)}><i /><b className="cifre">{number.format(now[s])}</b> {MANY[s]}</button></li>
          ))}
        </ul>
        <p className="sfat">{only == null ? 'Apasă pe o culoare ca să vezi doar oamenii aceia.' : 'Apasă din nou ca să îi vezi pe toți.'}</p>
      </div>
      <div className="colt">
        {close ? <button type="button" className="linie" onClick={back}>Toată România</button> : <p>Dă click pe orice lumină.<br />Fiecare e un om simulat.</p>}
        <button type="button" className="plin" onClick={onNext}>Cheamă sala pe hartă</button>
      </div>

      <div className="linia">
        <button type="button" className="linie" onClick={() => { if (day >= 30) setDay(0); setPlaying(!playing) }}>{playing ? 'Pauză' : day >= 30 ? 'De la început' : 'Pornește'}</button>
        <div>
          {data.counts.slice(1).map((c, i) => (
            <span key={i} data-on={i < day || undefined}>{[3, 2, 1].map((s) => <i key={s} data-state={s} style={{ height: `${c[s] / best * 100}%` }} />)}</span>
          ))}
          <u style={{ left: `${day / 30 * 100}%`, transitionDuration: playing ? `${pace}ms` : '.2s' }} />
          <input type="range" min="0" max="30" value={day} aria-label="Ziua" aria-valuetext={`Ziua ${day}`} onChange={(e) => { setPlaying(false); setDay(+e.target.value) }} />
        </div>
        <span className="cifre">30 de zile</span>
      </div>

      <div className="jos" ref={panel}>
        {error && <p className="greseala" role="alert">{error}</p>}
        {who && <>
          <section key={`a${who.id}`} className="om">
            <h2>{who.name}</h2>
            <p>{who.age} {of(who.age)}ani, {COUNTIES[who.county]}</p>
            <dl>
              <div><dt>Ascultă</dt><dd>{who.genres.map((g) => GENRES[g]).join(', ').toLowerCase() || 'fără un gen preferat'}</dd></div>
              <div><dt>Pe</dt><dd>{who.platforms.map((p) => PLATFORMS[p]).join(', ') || 'radio și TV, nu online'}</dd></div>
            </dl>
            <div className="prieteni">
              <p>{who.sex === 'F' ? 'Prietenii ei' : 'Prietenii lui'}: <strong>{told} din {who.friends.length}</strong> {told === 1 ? 'a auzit piesa' : 'au auzit piesa'}</p>
              <div>{friends.map(([f, s]) => <button type="button" key={f} data-state={s} aria-label={`Prieten: ${NAMES[s]}`} title={NAMES[s]} onClick={() => choose(f)} />)}</div>
              {friends.length > 0 && <small>Apasă pe un prieten ca să-l vezi.</small>}
            </div>
            <button type="button" className="linie" onClick={other}>Alt om la întâmplare</button>
          </section>

          <section key={`b${who.id}`} ref={story} className="poveste" data-state={who.state}>
            <h3>{who.state === 1 ? `A dat skip la ${clock(who.skip_second)}` : NAMES[who.state]}</h3>
            <Wave song={song} state={who.state} second={who.skip_second} />
            <ol>
              {who.state === 0 ? <li><b>30 de zile</b><span>Piesa nu a ajuns aici. {knew ? `${knew} ${of(knew)}${knew === 1 ? 'prieten a auzit-o' : 'prieteni au auzit-o'}, dar nu a trecut mai departe.` : 'Nici prietenii nu au auzit-o.'}</span></li> : <>
                <li data-later={day < who.day_heard || undefined}><b>Ziua {who.day_heard}</b><span>{found.from ? <>I-a trimis-o <Link p={found.from} onPick={choose} />.</> : 'A dat de ea din promovare.'}</span></li>
                {who.state === 1 && <li data-later={day < who.day_heard || undefined}><b>La {clock(who.skip_second)}</b><span>A trecut la altă piesă: {WHY[who.reason] ?? 'nu i-a plăcut'}.</span></li>}
                {found.to.length > 0 && <li data-later={day < found.to[0].day || undefined}><b>Ziua {found.to[0].day}</b><span>A trimis-o la {found.to.map((p, i) => <span key={p.id}>{i > 0 && (i === found.to.length - 1 ? ' și ' : ', ')}<Link p={p} onPick={choose} /></span>)}.</span></li>}
                {who.tired_day != null && <li data-later={day < who.tired_day || undefined}><b>Ziua {who.tired_day}</b><span>S-a săturat de ea, nu o mai trimite nimănui.</span></li>}
                {who.state > 1 && !found.to.length && <li><b>30 de zile</b><span>Nu a adus pe nimeni nou.</span></li>}
              </>}
              <li><b>Județul</b><span>În {COUNTIES[who.county]} au auzit-o {number.format(home.heard)} din {number.format(home.all)}{home.heard > 0 && `, iar ${number.format(home.loved)} ${home.loved === 1 ? 'o iubește' : 'o iubesc'}`}.</span></li>
            </ol>
            {who.state === 0 && home.someone >= 0 && <button type="button" className="linie" onClick={() => choose(home.someone)}>Vezi pe cineva din {COUNTIES[who.county]} care a auzit-o</button>}
            {who.state > 0 && <button type="button" className="linie" onClick={hear}>{who.state === 1 ? 'Ascultă clipa dinainte de skip' : 'Ascultă refrenul'}</button>}
          </section>

          <section key={`c${who.id}`} ref={talk}><Discutie who={who} simId={sim.id} memory={memory} onBusy={setBusy} /></section>
        </>}
      </div>
    </div>
  )
}
