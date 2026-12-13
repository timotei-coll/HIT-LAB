import { useEffect, useRef, useState } from 'react'
import { clock, GENRES, MOODS } from '../producer/options.js'
import { player } from './player.js'
import { createWaves } from './unde.js'

const percent = (v) => `${Math.round(v * 100)}%`

function parts({ intro_end: intro, chorus, chorus_sure: sure, duration }) { // bucatile pe care le-a gasit analiza, nimic ghicit
  const list = [], verse = intro >= 1 ? intro : 0, end = chorus ? chorus.start : duration
  if (verse) list.push(['intro', 0, Math.min(verse, end)])
  if (end - verse > 3) list.push([chorus ? 'vers' : 'piesa', verse, end])
  if (chorus) list.push([sure === false ? 'refren probabil' : 'refren', chorus.start, chorus.end, true])
  return list
}

function worst(curve) { // cele 5 secunde in care pleaca cei mai multi
  let best = { at: 0, lost: 0 }
  for (let s = 0; s + 5 < curve.length; s++) if (curve[s] - curve[s + 5] > best.lost + 1e-9) best = { at: s, lost: curve[s] - curve[s + 5] }
  return best
}

export default function Sunet({ active, piece, boredom, onRetry, onNext, veil, film }) {
  const { song, title, artist } = piece
  const [playing, setPlaying] = useState(false), [mute, setMute] = useState(false)
  const canvas = useRef(null), line = useRef(null), dot = useRef(null), tag = useRef(null), now = useRef(null), seek = useRef(null), curveRef = useRef(null)
  const curve = boredom.curve
  useEffect(() => { curveRef.current = curve }, [curve])

  useEffect(() => {
    const el = player.el, on = () => setPlaying(true), off = () => setPlaying(false), bad = () => { if (el.getAttribute('src')) setMute(true) }
    const all = { play: on, pause: off, ended: off, error: bad }
    for (const [k, f] of Object.entries(all)) el.addEventListener(k, f)
    return () => { for (const [k, f] of Object.entries(all)) el.removeEventListener(k, f) }
  }, [])

  const made = useRef(null)
  useEffect(() => { // barele se pregatesc cand alegi piesa, ca pagina sa apara fara sacadare
    const w = made.current = createWaves(canvas.current, song)
    w.draw({})
    return () => w.destroy()
  }, [song])

  useEffect(() => { // porneste odata cu pagina si se stinge cand pleci
    if (!active) return
    const waves = made.current
    const shade = veil.current
    let frame, dark = film ? 1 : 0
    waves.grow(film)
    player.play(0.6).catch(() => {})
    const draw = () => {
      frame = requestAnimationFrame(draw)
      const t = player.el.currentTime, at = Math.min(1, t / song.duration), { bass, bins } = player.listen(), c = curveRef.current
      waves.draw({ at, bass, bins })
      dark += (1 - bass * 0.4 - dark) * (dark < 0.5 ? 0.06 : 0.25) // harta sta pe loc, iar intunericul de peste ea bate pe bas
      shade.style.opacity = dark
      line.current.style.left = `${at * 100}%`
      now.current.textContent = clock(t)
      if (document.activeElement !== seek.current) seek.current.value = t
      if (c && dot.current) {
        const s = Math.min(c.length - 1, at * song.duration), k = Math.floor(s), v = c[k] + ((c[k + 1] ?? c[k]) - c[k]) * (s - k)
        dot.current.style.left = `${at * 100}%`; dot.current.style.top = `${(1 - v) * 100}%`
        tag.current.textContent = `${percent(v)} mai ascultă`
        tag.current.dataset.left = at > 0.86 || undefined
        if (at <= 0.86) delete tag.current.dataset.left
      }
    }
    draw()
    return () => { cancelAnimationFrame(frame); shade.style.opacity = ''; player.pause(0.7) }
  }, [active, song, veil, film])

  const jump = (e) => {
    const box = e.currentTarget.getBoundingClientRect()
    player.seek(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * song.duration)
  }
  const drag = { onPointerDown: (e) => { e.currentTarget.setPointerCapture(e.pointerId); jump(e) }, onPointerMove: (e) => { if (e.buttons) jump(e) } }
  const low = curve && worst(curve), chorus = song.chorus
  const path = curve?.map((v, s) => `${s ? 'L' : 'M'}${(s / song.duration * 100).toFixed(3)} ${((1 - v) * 100).toFixed(2)}`).join('')

  return (
    <div className="sunet">
      <header>
        <div>
          <h1>{title}</h1>
          <p>{[artist, song.bpm && `${Math.round(song.bpm)} de bătăi pe minut`, song.genre && GENRES[song.genre].toLowerCase(), song.mood && `atmosferă ${MOODS[song.mood]}`].filter(Boolean).join(', ')} <span className="semn-ai">Analiză făcută cu AI</span></p>
        </div>
        <div className="comenzi">
          <span className="cifre"><span ref={now}>0:00</span> din {clock(song.duration)}</span>
          {chorus && <button type="button" className="linie" disabled={mute} onClick={() => { player.seek(chorus.start); player.play() }}>Ascultă refrenul</button>}
          <button type="button" className="plin" disabled={mute} onClick={() => (playing ? player.pause() : player.play().catch(() => {}))}>{playing ? 'Pauză' : 'Ascultă piesa'}</button>
        </div>
      </header>
      {mute && <p className="greseala" role="alert">Fișierul cu sunet nu poate fi redat. Graficele sunt corecte, dar piesa nu se aude. Încarcă MP3-ul de la început.</p>}

      <div className="timp">
        <ol className="bucati">
          {parts(song).map(([name, a, b, hot]) => <li key={name} data-hot={hot} style={{ left: `${a / song.duration * 100}%`, width: `${(b - a) / song.duration * 100}%` }}>{(b - a) / song.duration > 0.04 && <span>{name}</span>}</li>)}
        </ol>
        <canvas ref={canvas} className="unde" aria-hidden="true" />
        <div className="prinde" {...drag} />
        <input ref={seek} className="ascuns" type="range" min="0" max={song.duration} step="1" defaultValue="0" aria-label="Momentul din piesă" onChange={(e) => player.seek(+e.target.value)} />
        <div className="plictiseala" {...drag}>
          {curve ? (
            <>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`Câți mai ascultă: la final au rămas ${percent(curve.at(-1))}`}>
                {chorus && <rect x={chorus.start / song.duration * 100} y="0" width={(chorus.end - chorus.start) / song.duration * 100} height="100" className="refren" />}
                <path className="arie" d={`${path}V100H0Z`} /><path className="curba" d={path} />
              </svg>
              <i className="punct" ref={dot}><b ref={tag} className="cifre" /></i>
            </>
          ) : boredom.error ? <p role="alert">{boredom.error} <button type="button" onClick={onRetry}>Încearcă din nou</button></p> : <p role="status">Calculăm cât rezistă ascultătorii…</p>}
          <span className="sus-jos">100%</span><span className="sus-jos jos">0%</span>
        </div>
        <i className="acum" ref={line} aria-hidden="true" />
      </div>

      <footer>
        <p><b>Când se plictisesc.</b> Estimare din simulare, pentru {boredom.who}.</p>
        {curve && <p>{low.lost > 0.005 && <>Cei mai mulți pleacă între {clock(low.at)} și {clock(low.at + 5)}: <b>{percent(low.lost)}</b>. </>}{chorus && <>La primul refren mai ascultă <b>{percent(curve[Math.min(curve.length - 1, Math.floor(chorus.start))])}</b>.</>}</p>}
        <button type="button" className="coboara" onClick={onNext}>Alege publicul <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v15M5.5 12.5 12 19l6.5-6.5" /></svg></button>
      </footer>
    </div>
  )
}
