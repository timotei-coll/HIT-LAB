import { useCallback, useEffect, useRef, useState } from 'react'
import { simulate } from '../producer/api.js'
import { EVERYONE } from '../producer/options.js'
import Castigator from './Castigator.jsx'
import Cedaca from './Cedaca.jsx'
import { createSmoke } from './fum.js'
import Harta from './Harta.jsx'
import Piesa from './Piesa.jsx'
import { player } from './player.js'
import Public from './Public.jsx'
import { nameOf, toTarget } from './public.js'
import Sala from './Sala.jsx'
import Sunet from './Sunet.jsx'
import { createPass } from './trecere.js'
import Urme from './Urme.jsx'
import { ABOVE, ASIDE, CROWN, RISE, ROOM, STAGE, START } from './zile.js'

// Locurile, unul sub altul: tara cu intrebarea, cutia pentru piesa, sunetul, publicul, „ce-ar fi daca”, harta cu cele 30 de zile, telefonul cu codul QR, clipul castigator.
const PLACES = ['tara', 'piesa', 'sunet', 'public', 'cedaca', 'harta', 'sala', 'castigator']
const VIEWS = { // unde sta drona in fiecare loc; pagina cu publicul isi muta singura drona
  tara: 'tara',
  piesa: { cam: { x: 0, z: 4.15, far: 7.6, pitch: 38, yaw: 0 } }, // tara urca spre marginea de sus
  sunet: { cam: { x: 0, z: 0.9, far: 8.6, pitch: 44, yaw: 0 } },
  cedaca: { cam: { x: 0, z: 0.9, far: 8.6, pitch: 45.33, yaw: 1.16 } }, // exact ultimul cadru din ceata.mp4
}
VIEWS.harta = ABOVE; VIEWS.sala = ROOM; VIEWS.castigator = CROWN
const CALM = new Uint8Array(10000) // nimeni n-a auzit piesa inca
const FOG = { cam: { x: 0, z: 0.9, far: 8.6, pitch: 45.63, yaw: 1.35 } } // exact primul cadru din ceata.mp4
const soon = (ms) => performance.now() + ms
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms))
const NOBODY = { ages: null, counties: null, genres: [], platforms: [], promotion: 1 }
const IDLE = { busy: false, error: null, done: null }
const ALL = 'toată România'
const hide = (on) => document.body.toggleAttribute('data-film', on) // sub o trecere, pagina se stinge

const Arrow = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v15M5.5 12.5 12 19l6.5-6.5" /></svg>

export default function Scena({ tara, first }) {
  const [place, setPlace] = useState(first), [cut, setCut] = useState(false), [piece, setPiece] = useState(null), [nudge, setNudge] = useState(0)
  const [boredom, setBoredom] = useState({ curve: null, error: null, who: ALL })
  const [choice, setChoice] = useState(NOBODY), [run, setRun] = useState(IDLE), [sim, setSim] = useState(null), [landed, setLanded] = useState(false), [warm, setWarm] = useState(false), [leaving, setLeaving] = useState(false)
  const canvas = useRef(null), smoke = useRef(null), pass = useRef(null), quiet = useRef(0), veil = useRef(null), still = useRef(0), covered = useRef(false), fog = useRef(null), sky = useRef(null), gold = useRef(null), crown = useRef(null), crown0 = useRef(null), last0 = useRef(null), flying = useRef(false), nextWaves = useRef(null), job = useRef(0), run0 = useRef(null), dive0 = useRef(null), fly0 = useRef(null), waiting = useRef(false), where = useRef(first)
  const now = PLACES.indexOf(place)

  async function estimate(p) { // curba plictiselii pentru toata tara, pana se alege publicul
    const id = ++job.current
    setBoredom({ curve: null, error: null, who: ALL })
    try {
      const sim = await simulate(p.song.song_id, EVERYONE)
      if (id === job.current) setBoredom({ curve: sim.summary.skip_curve, error: null, who: ALL })
    } catch (e) { if (id === job.current) setBoredom({ curve: null, error: e.message, who: ALL }) }
  }

  function choose(p) {
    if (piece?.audio?.startsWith('blob:') && p !== piece) URL.revokeObjectURL(piece.audio)
    setPiece(p); setRun(IDLE); setSim(null)
    player.load(p?.audio)
    if (p) estimate(p); else job.current++
  }

  async function fly() { // textul se stinge, camera arata toata tara, vine ceata, iar din ea apar undele piesei
    if (flying.current) return
    flying.current = true
    hide(true); tara.states(null); if (!tara.weak) { tara.view(FOG, 1.5); tara.shift(0, 1.5); tara.sway(0, 1.5) }
    await wait(tara.weak ? 200 : 1550)
    tara.pause() // camera a ajuns si nu mai misca nimic: placa video ramane libera pentru video
    const arrive = () => { if (covered.current) return; freeze(0, 'cedaca'); covered.current = true; setCut(true); setPlace('cedaca') }
    await fog.current.play(arrive)
    if (where.current !== 'cedaca') arrive() // sarita inainte sa acopere ecranul, sau fara video
    nextWaves.current?.grow()
    hide(false); flying.current = false
    quiet.current = soon(900)
  }

  async function dive() { // camera coboara printre nori, pana se vede Romania de sus; jos ramane loc pentru oameni
    if (flying.current || !sim) return
    flying.current = true
    hide(true); setLanded(false)
    const arrive = () => {
      clearTimeout(still.current); covered.current = true
      tara.resume(); tara.view(ABOVE, 0); tara.shift(0, 0); tara.sway(0, 0); tara.rise(RISE, 0); tara.dim(0.2, 0); tara.vivid(1, 0); tara.states(CALM)
      setCut(true); setPlace('harta')
    }
    await wait(250)
    await sky.current.play(arrive)
    if (where.current !== 'harta') arrive()
    tara.resume()
    hide(false); setLanded(true); tara.sway(1, 3); flying.current = false
    quiet.current = soon(900)
  }

  async function last() { // toate luminile se fac de aur, curg impreuna intr-un rau si intra in telefon
    if (flying.current || !sim) return
    flying.current = true
    hide(true); setLanded(false); document.body.toggleAttribute('data-aur', true)
    await wait(60) // zilele s-au oprit; altfel o zi pornita chiar acum ar aprinde iar culorile
    tara.calm(); tara.states(null); tara.vivid(0); tara.rise(0); tara.shift(0); if (!tara.weak) { tara.sway(0, 1.5); tara.view(START, 1.6) }
    await wait(tara.weak ? 200 : 1650)
    tara.pause(); setWarm(true) // de obicei e deja pregatit
    await wait(60)
    const arrive = () => {
      covered.current = true
      tara.resume(); tara.view(STAGE, 0); tara.shift(ASIDE, 0); tara.sway(0, 0); tara.rise(0, 0); tara.dim(0.16, 0); tara.vivid(1, 0); tara.states(CALM)
      setCut(true); setPlace('sala')
    }
    await gold.current.play(arrive)
    if (where.current !== 'sala') arrive()
    tara.resume()
    document.body.toggleAttribute('data-aur', false); hide(false); setLanded(true); tara.sway(1, 3); flying.current = false
    quiet.current = soon(900)
  }

  async function win() { // telefonul se inchide, zboara in mijloc prin lumina de aur si se redeschide cu clipul castigator
    if (flying.current || !sim) return
    flying.current = true; setLeaving(true)
    tara.calm(); tara.dim(0.16, 0.8); tara.background(null); tara.leave(); tara.states(CALM); tara.sway(0, 1.2); tara.view(STAGE, 1.3)
    await wait(1400)
    setLanded(false); tara.pause()
    const arrive = () => {
      covered.current = true
      tara.resume(); tara.view(CROWN, 0); tara.shift(0, 0); tara.sway(0, 0); tara.dim(0.12, 0); tara.states(CALM)
      setCut(true); setPlace('castigator')
    }
    await crown.current.play(arrive)
    if (where.current !== 'castigator') arrive()
    tara.resume(); setLanded(true); setLeaving(false); tara.sway(0.6, 3); flying.current = false
    quiet.current = soon(900)
  }

  async function start() {
    const target = toTarget(choice)
    if (!target || run.busy || flying.current) return
    if (run.done?.heard) return fly() // aceleasi alegeri: rezultatul e deja aici
    const id = ++job.current
    setRun({ busy: true, error: null, done: null })
    try {
      const result = await simulate(piece.song.song_id, target), { summary, sim_id: simId } = result
      if (id !== job.current) return
      setRun({ busy: false, error: null, done: summary })
      if (!summary.heard) return
      setBoredom({ curve: summary.skip_curve, error: null, who: nameOf(choice) })
      setSim({ id: simId, result, who: nameOf(choice), heard: summary.heard, loved: summary.loved })
      waiting.current = true // pagina noua isi pregateste barele, apoi porneste zborul (`ready`)
    } catch (e) { if (id === job.current) setRun({ busy: false, error: e.message, done: null }) }
  }

  // Pagina cu sunetul are harta nemiscata in spate: o desenam o data, apoi placa video ramane libera pentru bare si video.
  const freeze = useCallback((seconds, to = 'sunet') => {
    clearTimeout(still.current)
    tara.rise(0, seconds); tara.vivid(0); tara.view(VIEWS[to], seconds); tara.sway(to === 'cedaca' ? 0 : 1, seconds); tara.shift(0, seconds); tara.dim(0.3, seconds); tara.resume()
    still.current = setTimeout(() => tara.pause(), seconds * 1000 + 120)
  }, [tara])

  useEffect(() => { run0.current = start; dive0.current = dive; last0.current = last; crown0.current = win; fly0.current = fly; where.current = place })
  const ready = useCallback(() => requestAnimationFrame(() => {
    if (waiting.current && where.current === 'public' && nextWaves.current) fly0.current()
    waiting.current = false
  }), [])

  const go = useCallback(async (step) => {
    if (pass.current?.running) return pass.current.skip()
    if (flying.current) return [fog, sky, gold, crown].find((p) => p.current.running)?.current.skip()
    const to = PLACES[now + step]
    if (!to || performance.now() < quiet.current) return
    if (to === 'cedaca' && step > 0) return run0.current() // Space pe pagina cu publicul = Simuleaza
    if (to === 'harta' && step > 0) return dive0.current()
    if (to === 'sala' && step > 0) return last0.current()
    if (to === 'castigator') return crown0.current()
    if (to === 'sunet' && !piece) return setNudge((n) => n + 1) // intai piesa
    quiet.current = performance.now() + 900 // o miscare lunga de rotita inseamna un singur pas
    let film = false
    if (to === 'sunet' && step > 0) { hide(true); film = await pass.current.play(() => { smoke.current.stop(); freeze(0); covered.current = true }); hide(false) }
    setCut(film) // dupa video, pagina e deja la locul ei; fara video, aluneca la fel ca celelalte
    quiet.current = performance.now() + 900
    setLanded(to === 'harta' || to === 'sala')
    setPlace(to)
  }, [now, piece, freeze])

  useEffect(() => {
    smoke.current = createSmoke(canvas.current); pass.current = createPass('/trecere/sunet.mp4'); fog.current = createPass('/trecere/ceata.mp4', { reveal: 0.8, soft: true, muted: true }); sky.current = createPass('/trecere/nori.mp4', { reveal: 0.5, soft: true, muted: true }); gold.current = createPass('/trecere/telefon.mp4', { reveal: 0.6, soft: true, muted: true }); crown.current = createPass('/trecere/castigator.mp4', { reveal: 0.6, soft: true, muted: true })
    return () => { smoke.current.destroy(); pass.current.destroy(); fog.current.destroy(); sky.current.destroy(); gold.current.destroy(); crown.current.destroy() }
  }, [])

  useEffect(() => { // telefonul 3D de la final se pregateste din timp, pe o pagina unde nu se misca nimic
    if (place !== 'cedaca' || warm) return
    const t = setTimeout(() => setWarm(true), 3500)
    return () => clearTimeout(t)
  }, [place, warm])

  const fresh = useRef(true)
  useEffect(() => {
    if (place === 'sunet' || place === 'cedaca') { // daca harta a fost pregatita sub video, nu mai e nimic de facut
      if (covered.current) covered.current = false; else freeze(cut ? 0 : 1.7, place)
      smoke.current.on(false)
      history.replaceState(null, '', '#piesa')
      return
    }
    clearTimeout(still.current); tara.resume()
    const end = place === 'sala' || place === 'castigator', stage = (s) => { tara.states(CALM); tara.vivid(1, s); tara.dim(place === 'sala' ? 0.16 : 0.12, s) } // curatenia hartii dinainte e deja facuta
    document.body.toggleAttribute('data-sala', end)
    if ((place === 'harta' || end) && covered.current) { covered.current = false; smoke.current.on(false); if (end) stage(0); if (flying.current) { tara.settle(); tara.pause() } return } // sub video, un singur cadru // totul s-a pregatit sub nori
    if (end) { tara.sway(1); tara.rise(0); tara.view(VIEWS[place], 1.7); tara.shift(place === 'sala' ? ASIDE : 0, 1.7); stage(1); smoke.current.on(false); return } // inapoi de la castigator
    const back = place === 'harta' // de la telefon, inapoi la cele 30 de zile
    tara.sway(1); tara.rise(back ? RISE : 0); tara.vivid(back ? 1 : 0)
    if (VIEWS[place] && (!fresh.current || place !== 'tara')) tara.view(VIEWS[place], fresh.current ? 0 : 1.7)
    tara.shift(place === 'public' ? 0.185 : 0, fresh.current ? 0 : 1.7)
    fresh.current = false
    tara.dim(back ? 0.2 : place === 'piesa' ? 0.3 : 1)
    smoke.current.on(place === 'piesa')
    history.replaceState(null, '', place === 'tara' ? location.pathname : '#piesa')
  }, [place, tara, freeze]) // eslint-disable-line react-hooks/exhaustive-deps -- `cut` se schimba odata cu `place`

  useEffect(() => {
    const tab = document.documentElement.dataset // cine merge cu Tab vede conturul si apasa butoanele cu Space; dupa un click, Space merge mai departe
    const touch = () => { delete tab.tab }
    const key = (e) => {
      if (e.key === 'Tab') tab.tab = ''
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.target.matches?.('input[type=text]')) return
      const on = e.target.closest?.('input, summary, button, a, [role=slider]'), seen = on && 'tab' in tab
      const next = e.code === 'Space' || ['ArrowDown', 'ArrowRight', 'PageDown'].includes(e.key), back = ['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)
      if (e.target.matches?.('input[type=range], [role=slider]') && /^Arrow/.test(e.key)) return // sagetile muta bara
      if ((!next && !back) || (seen && (e.code === 'Space' || on.matches('input, [role=slider]')))) return
      e.preventDefault()
      go(next ? 1 : -1)
    }
    const wheel = (e) => { const s = Math.sign(e.deltaY); if (Math.abs(e.deltaY) > 12 && now < 2 && now + s < 2) go(s) } // rotita doar intre primele doua
    addEventListener('pointerdown', touch); addEventListener('keydown', key); addEventListener('wheel', wheel, { passive: true })
    return () => { removeEventListener('pointerdown', touch); removeEventListener('keydown', key); removeEventListener('wheel', wheel) }
  }, [go, now])

  const at = (name) => { const i = PLACES.indexOf(name); return { 'data-at': i < now ? 'sus' : i > now ? 'jos' : 'aici', inert: i !== now } }
  return (
    <>
      <canvas ref={canvas} className="fum" data-on={place === 'piesa' || undefined} aria-hidden="true" />
      <div className="val" ref={veil} data-place={place} />
      <div className="scena" data-cut={cut || undefined}>
        <section className="loc intrebare" {...at('tara')}>
          <h1>Ce piesă introduci?</h1>
          <button type="button" className="coboara" onClick={() => go(1)}>Alege piesa <Arrow /></button>
        </section>
        <section className="loc" {...at('piesa')} aria-label="Piesa">
          <Piesa active={place === 'piesa'} chosen={piece} onChoose={choose} onNext={() => go(1)} nudge={nudge} />
        </section>
        <section className="loc" {...at('sunet')} aria-label="Cum sună">
          {piece && <Sunet key={piece.audio} active={place === 'sunet'} piece={piece} boredom={boredom} onRetry={() => estimate(piece)} onNext={() => go(1)} veil={veil} film={cut} />}
        </section>
        <section className="loc" {...at('public')} aria-label="Publicul">
          <Public active={place === 'public'} tara={tara} choice={choice} onChange={(c) => { setChoice(c); setRun(IDLE) }} onRun={start} run={run} />
        </section>
        <section className="loc" {...at('cedaca')} aria-label="Ce-ar fi dacă">
          {sim && <Cedaca key={sim.id} active={place === 'cedaca'} piece={piece} sim={sim} wavesRef={nextWaves} onReady={ready} onNext={() => go(1)} />}
        </section>
        <section className="loc" {...at('harta')} aria-label="Cele 30 de zile">
          {sim && <Harta key={sim.id} active={place === 'harta'} shown={landed && place === 'harta'} tara={tara} piece={piece} sim={sim} onNext={() => go(1)} />}
        </section>
        <section className="loc" {...at('sala')} aria-label="Sala">
          {sim && <Sala active={place === 'sala'} warm={warm} shown={landed && place === 'sala'} leaving={leaving} tara={tara} piece={piece} sim={sim} onNext={() => go(1)} />}
        </section>
        <section className="loc" {...at('castigator')} aria-label="Clipul câștigător">
          {sim && <Castigator active={place === 'castigator'} warm={warm} shown={landed && place === 'castigator'} tara={tara} piece={piece} />}
        </section>
        <Urme on={place === 'sala' || place === 'castigator'} shown={landed && !leaving && (place === 'sala' || place === 'castigator')} place={place} />
      </div>
    </>
  )
}
