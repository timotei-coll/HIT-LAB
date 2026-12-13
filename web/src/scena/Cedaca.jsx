import { useCallback, useEffect, useRef, useState } from 'react'
import { whatIf } from '../producer/api.js'
import { clock } from '../producer/options.js'
import { createWaves } from './unde.js'

// „Ce-ar fi daca mutam refrenul?” Calculul este al lui Doby (/api/simulate/whatif): mutam doua marcaje si intrebam din nou acelasi public.
const REASONS = { intro_too_long: 'Intro prea lung', low_energy: 'Energie prea mică', not_my_genre: 'Nu e genul lor', too_repetitive: 'Prea repetitivă' }
const number = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 1 })
const round = (v) => Math.round(v * 10) / 10
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

function Change({ before, after, unit = '', less }) { // less = mai putin inseamna mai bine
  const d = round(after - before)
  if (!d) return <span className="schimb">la fel</span>
  return <span className="schimb" data-good={(less ? d < 0 : d > 0) ? 'da' : 'nu'}>{d > 0 ? '+' : '−'}{number.format(Math.abs(d))}{unit}</span>
}

function verdict(a, b) { // aceeasi regula ca in panoul lui Doby: intai scorul, apoi cati ajung la refren
  const score = b.hit_score - a.hit_score, reach = b.reach_chorus - a.reach_chorus
  if (score >= 1) return ['da', 'Mai bună pentru publicul ăsta']
  if (score <= -1) return ['nu', 'Mai slabă pentru publicul ăsta']
  if (reach >= 2) return ['da', 'Puțin mai bună: mai mulți ajung la refren']
  if (reach <= -2) return ['nu', 'Puțin mai slabă: mai puțini ajung la refren']
  return ['', 'Cam la fel pentru publicul ăsta']
}

function Handle({ name, at, max, limit, duration, onMove, onDone, side }) {
  const bar = useRef(null)
  const move = (v) => onMove(clamp(Math.round(v * 2) / 2, 0, limit))
  const place = (e) => { const r = bar.current.parentElement.getBoundingClientRect(); move((e.clientX - r.left) / r.width * duration) }
  return (
    <div ref={bar} className="maner" data-side={side} role="slider" tabIndex={0} aria-label={name} aria-valuemin={0} aria-valuemax={Math.round(max)} aria-valuenow={Math.round(at)} aria-valuetext={clock(at)}
      style={{ left: `${at / duration * 100}%` }}
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId) }}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) place(e) }}
      onPointerUp={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) { e.currentTarget.releasePointerCapture(e.pointerId); onDone() } }}
      onKeyDown={(e) => { const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (d) { e.preventDefault(); move(at + d) } }}
      onKeyUp={(e) => { if (e.key.startsWith('Arrow')) onDone() }}>
      <span>{name} <b className="cifre">{clock(at)}</b></span>
    </div>
  )
}

export default function Cedaca({ active, piece, sim, wavesRef, onReady, onNext }) {
  const { song, title } = piece, { duration } = song
  const start = { intro: song.intro_end ?? 0, chorus: song.chorus?.start ?? 0 }, length = song.chorus ? song.chorus.end - song.chorus.start : 0
  const [marks, setMarks] = useState(start), [data, setData] = useState(null), [busy, setBusy] = useState(true), [error, setError] = useState(null)
  const canvas = useRef(null), last = useRef(0), live = useRef(marks)

  const ask = useCallback(async (m) => {
    const id = ++last.current
    setBusy(true); setError(null)
    try {
      const answer = await whatIf(sim.id, m?.intro, m?.chorus)
      if (id === last.current) { setData(answer); setBusy(false) }
    } catch (e) { if (id === last.current) { setError(e.message); setBusy(false) } }
  }, [sim.id])
  useEffect(() => { const n = last; ask(); return () => { n.current++ } }, [ask]) // eslint-disable-line react-hooks/set-state-in-effect -- primul raspuns, cu piesa asa cum e

  useEffect(() => {
    const w = wavesRef.current = createWaves(canvas.current, song)
    w.ready(); onReady()
    return () => { w.destroy(); wavesRef.current = null }
  }, [song, wavesRef, onReady])
  useEffect(() => {
    wavesRef.current?.mark(marks.intro, marks.chorus, Math.min(duration, marks.chorus + length))
  }, [marks, duration, length, wavesRef])
  useEffect(() => {
    if (!active) return
    let frame
    const draw = () => { frame = requestAnimationFrame(draw); wavesRef.current?.draw({ at: -1 }) }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [active, wavesRef])

  const put = (change) => { live.current = { ...live.current, ...change }; setMarks(live.current) } // tinut minte pe loc, ca la ridicarea degetului sa plece exact ce se vede
  const moved = marks.intro !== start.intro || marks.chorus !== start.chorus
  const a = data?.original, b = data?.whatif, ref = data?.benchmark
  const [good, text] = a ? verdict(a, b) : ['', '']
  const most = a ? Math.max(1, ...Object.keys(REASONS).flatMap((k) => [a.reasons[k] ?? 0, b.reasons[k] ?? 0])) : 1
  const close = (marks.chorus - marks.intro) / duration < 0.15

  return (
    <div className="cedaca">
      <header>
        <div>
          <h1>Ce-ar fi dacă mutăm refrenul?</h1>
          <p>{title}, pentru {sim.who}. Au auzit-o <b>{number.format(sim.heard)}</b> din 10.000{sim.heard > 0 && <>, iar <b>{Math.round(sim.loved / sim.heard * 100)}%</b> dintre ei o iubesc</>}.</p>
        </div>
        <button type="button" className="linie" disabled={!moved || busy} onClick={() => { put(start); ask() }}>Pune la loc</button>
        <button type="button" className="linie inainte" onClick={onNext}>Vezi cele 30 de zile pe hartă</button>
      </header>

      <div className="banda">
        <canvas ref={canvas} className="unde" aria-hidden="true" />
        {song.chorus && <div className="manere">
          {moved && <><i className="fosta" style={{ left: `${start.intro / duration * 100}%` }} /><i className="fosta" style={{ left: `${start.chorus / duration * 100}%` }} /></>}
          <Handle name="Intro până la" at={marks.intro} max={marks.chorus} limit={marks.chorus} duration={duration} side={marks.intro / duration < 0.12 ? 'dreapta' : 'stanga'}
            onMove={(v) => put({ intro: Math.min(v, live.current.chorus) })} onDone={() => ask(live.current)} />
          <Handle name="Refren de la" at={marks.chorus} max={duration - 1} limit={duration - 1} duration={duration} side={`${marks.chorus / duration > 0.86 ? 'stanga' : 'dreapta'}${close ? ' sus' : ''}${(marks.chorus - marks.intro) / duration < 0.025 ? ' lipit' : ''}`}
            onMove={(v) => put({ chorus: v, intro: Math.min(live.current.intro, v) })} onDone={() => ask(live.current)} />
        </div>}
        <span className="capat cifre">0:00</span><span className="capat final cifre">{clock(duration)}</span>
      </div>

      <p className="verdict" role="status" data-good={busy ? '' : moved ? good : ''}>
        {error ?? (busy ? (data ? 'Întrebăm din nou același public…' : 'Întrebăm publicul…') : moved ? text : 'Trage de cele două bare și vezi cum reacționează același public')}
        {error && song.chorus && <button type="button" onClick={() => ask(live.current)}>Încearcă din nou</button>}
      </p>

      {a && (
        <div className="cifrele" data-busy={busy || undefined}>
          <section>
            <p className="mare"><strong className="cifre">{number.format(Math.round(b.reach_chorus))}%</strong><span>ajung la refren<br />{moved && <>erau {number.format(a.reach_chorus)}% <Change before={a.reach_chorus} after={b.reach_chorus} unit=" puncte" /></>}</span></p>
            <dl>
              <div><dt>Scorul piesei</dt><dd><b className="cifre">{number.format(b.hit_score)}</b> din 100 {moved && <Change before={a.hit_score} after={b.hit_score} />}<small>media a 3 simulări, între {b.hit_score_range[0]} și {b.hit_score_range[1]}</small></dd></div>
              <div><dt>Dau skip</dt><dd><b className="cifre">{number.format(b.skip_rate)}%</b> {moved && <Change before={a.skip_rate} after={b.skip_rate} less />}<small>{moved ? `erau ${number.format(a.skip_rate)}%` : 'din cei care au pornit piesa'}</small></dd></div>
            </dl>
          </section>
          <section>
            <h2>De ce dau skip</h2>
            <ul className="motive">
              {Object.entries(REASONS).map(([k, name]) => (
                <li key={k}>
                  <span>{name}</span><span className="cifre">{moved && <><s>{a.reasons[k] ?? 0}</s> </>}<b>{b.reasons[k] ?? 0}</b></span>
                  <i><u style={{ width: `${(a.reasons[k] ?? 0) / most * 100}%` }} /><em style={{ width: `${(b.reasons[k] ?? 0) / most * 100}%` }} /></i>
                </li>
              ))}
            </ul>
            <p className="nota">Oameni care au dat skip, adunați din 3 simulări. Linia subțire e piesa neschimbată.</p>
          </section>
          <section>
            <h2>Față de piese reale</h2>
            <p className="reper"><b className="cifre">{number.format(b.completion_80)}%</b> ascultă peste 80% din piesă {moved && <Change before={a.completion_80} after={b.completion_80} unit=" puncte" />}</p>
            {ref && <>
              <div className="scara" role="img" aria-label={`Piesa: ${b.completion_80}%. Piese reale: între ${ref.p10}% și ${ref.p90}%, la mijloc ${ref.median}%`}>
                <i className="zona" style={{ left: `${ref.p10}%`, width: `${ref.p90 - ref.p10}%` }} /><i className="mijloc" style={{ left: `${ref.median}%` }} />
                {moved && <i className="inainte" style={{ left: `${a.completion_80}%` }} />}<i className="acuma" style={{ left: `${b.completion_80}%` }} />
                <span style={{ left: 0 }}>0%</span><span style={{ left: `${ref.median}%` }}>{number.format(ref.median)}%</span><span style={{ left: '100%' }}>100%</span>
              </div>
              <p className="nota">Zona albastră: 8 din 10 piese reale de pe Deezer, {number.format(ref.p10)}–{number.format(ref.p90)}%. Linia e mijlocul celor {ref.songs} de piese. Date din altă țară și alt an (Ex2Vec 2023, CC BY 4.0), deci doar ca reper.</p>
            </>}
          </section>
        </div>
      )}
      {a && <p className="subsol">Ascultătorii sunt simulați. Mutăm doar marcajele, sunetul piesei rămâne la fel.</p>}
    </div>
  )
}
