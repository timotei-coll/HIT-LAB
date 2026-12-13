import { useEffect, useRef, useState } from 'react'
import { analyzeSong } from '../producer/api.js'
import { clock, GENRES } from '../producer/options.js'

const NAMES = { // titlul, artistul si sunetul din public/audio; analiza vine din fisier
  'analysis-minelli-full-option': ['Full Option', 'Minelli', 'piesa-full-option'],
  'analysis-carlas-dreams-ae': ['Ae', 'Carla’s Dreams', 'piesa-ae'],
  'analysis-the-motans-la-galop': ['La galop', 'The Motans', 'piesa-la-galop'],
}
const files = import.meta.glob('../../../data/examples/*.json', { eager: true, import: 'default' })
const READY = Object.entries(NAMES).map(([file, [title, artist, audio]]) => ({ audio: `/audio/${audio}.mp3`, song: files[`../../../data/examples/${file}.json`], title, artist })).filter((r) => r.song)

// Coperta: cercul e energia piesei, secunda cu secunda; refrenul e colorat.
function Cover({ song, title }) {
  const n = 72, { energy, chorus, duration } = song
  return (
    <svg viewBox="-100 -100 200 200" aria-hidden="true">
      <rect x="-100" y="-100" width="200" height="200" fill="#0b1226" />
      {Array.from({ length: n }, (_, i) => {
        const s = (i / n) * duration, v = energy[Math.min(energy.length - 1, Math.floor((i / n) * energy.length))] ?? 0, hot = chorus && s >= chorus.start && s < chorus.end
        return <line key={i} x1="0" y1="-34" x2="0" y2={-38 - v * 44} stroke={hot ? '#9dc0ff' : '#3667b8'} strokeWidth="3" strokeLinecap="round" transform={`rotate(${(i / n) * 360})`} />
      })}
      <text x="0" y="5" textAnchor="middle" fontFamily="Georgia, serif" fontSize="15" fill="#f1ece2">{title}</text>
    </svg>
  )
}

function Seconds() {
  const [s, setS] = useState(0)
  useEffect(() => { const t = setInterval(() => setS((v) => v + 1), 1000); return () => clearInterval(t) }, [])
  return <span className="cifre">{clock(s)}</span>
}

export default function Piesa({ active, chosen, onChoose, onNext, nudge }) {
  const [busy, setBusy] = useState(null), [error, setError] = useState(null), [over, setOver] = useState(false), [hover, setHover] = useState(null)
  const input = useRef(null), request = useRef(null), cover = useRef(null)

  async function upload(file) {
    if (busy) return
    const name = file.name.replace(/\.[^.]+$/, '')
    setError(null); onChoose(null)
    if (!/\.(mp3|wav)$/i.test(file.name)) return setError('Merge doar cu MP3 sau WAV. Alege alt fișier.')
    const c = request.current = new AbortController()
    setBusy(name)
    try {
      const song = await analyzeSong(file, c.signal)
      onChoose({ song, title: song.title || name, artist: null, audio: URL.createObjectURL(file) })
    } catch (e) {
      if (e.name !== 'AbortError') setError(e.message)
    }
    setBusy(null)
  }
  const latest = useRef(upload)
  useEffect(() => { latest.current = upload })

  useEffect(() => { // fisierul poate fi lasat oriunde pe ecran, nu doar in cutie
    let depth = 0
    const file = (e) => e.dataTransfer?.types.includes('Files')
    const enter = (e) => { if (file(e)) { e.preventDefault(); depth++; setOver(true) } }
    const leave = (e) => { if (file(e) && --depth <= 0) { depth = 0; setOver(false) } }
    const still = (e) => { if (file(e)) e.preventDefault() }
    const drop = (e) => { if (!file(e)) return; e.preventDefault(); depth = 0; setOver(false); if (active && e.dataTransfer.files[0]) latest.current(e.dataTransfer.files[0]) }
    const all = { dragenter: enter, dragleave: leave, dragover: still, drop }
    for (const [k, f] of Object.entries(all)) addEventListener(k, f)
    return () => { for (const [k, f] of Object.entries(all)) removeEventListener(k, f) }
  }, [active])

  useEffect(() => { // coperta vine dupa mouse, putin in urma, si se inclina in directia in care mergi
    if (hover == null) return
    let frame, x = hover.x, y = hover.y, tx = x, ty = y
    const move = (e) => { tx = e.clientX; ty = e.clientY }
    const draw = () => {
      frame = requestAnimationFrame(draw)
      const dx = tx - x
      x += dx * 0.14; y += (ty - y) * 0.14
      if (cover.current) cover.current.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${-7 + Math.max(-14, Math.min(14, dx * 0.12))}deg)`
    }
    addEventListener('pointermove', move); frame = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(frame); removeEventListener('pointermove', move) }
  }, [hover])

  return (
    <div className="piesa">
      <div className="cutie" data-over={over || undefined} data-busy={busy ? '' : undefined}>
        {busy ? (
          <div role="status">
            <strong>Ascultăm „{busy}”</strong>
            <p>Căutăm ritmul, vocea și refrenul. Durează un minut sau două. <Seconds /></p>
            <button type="button" className="linie" onClick={() => request.current?.abort()}>Renunță</button>
          </div>
        ) : chosen ? (
          <div role="status">
            <strong>{chosen.title}</strong>
            <p>{[chosen.artist, clock(chosen.song.duration), chosen.song.chorus && `refrenul la ${clock(chosen.song.chorus.start)}`].filter(Boolean).join(', ')}</p>
            <div className="doua"><button type="button" className="plin" onClick={onNext}>Ascultă piesa</button>
            <button type="button" className="linie" onClick={() => { onChoose(null); setError(null) }}>Schimbă piesa</button></div>
          </div>
        ) : (
          <div key={nudge} data-nudge={nudge || undefined}>
            <strong>{over ? 'Dă-i drumul' : nudge ? 'Întâi alege o piesă' : 'Trage piesa aici'}</strong>
            <p>MP3 sau WAV, cel mult 10 minute</p>
            <button type="button" className="plin" onClick={() => input.current.click()}>Alege fișierul</button>
          </div>
        )}
        <input ref={input} type="file" accept=".mp3,.wav,audio/mpeg,audio/wav" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) upload(f) }} />
      </div>
      {error && <p className="greseala" role="alert">{error}</p>}

      <div className="lista" inert={!!busy}>
        <h2>Sau una deja analizată</h2>
        <ul onPointerLeave={() => setHover(null)}>
          {READY.map((r, i) => (
            <li key={r.title}>
              <button type="button" aria-pressed={chosen === r} onClick={() => { setError(null); onChoose(r) }}
                onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHover((h) => ({ i, x: h?.x ?? e.clientX, y: h?.y ?? e.clientY })) }}>
                <b>{r.title}</b><span>{r.artist}</span><span>{GENRES[r.song.genre]}</span><span className="cifre">{clock(r.song.duration)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {hover && <div className="coperta" ref={cover} style={{ transform: `translate(${hover.x}px, ${hover.y}px) translate(-50%, -50%) rotate(-7deg)` }}><Cover key={hover.i} {...READY[hover.i]} /></div>}
    </div>
  )
}
