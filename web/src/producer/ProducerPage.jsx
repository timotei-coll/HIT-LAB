import { useEffect, useRef, useState } from 'react'
import { analyzeSong, simulate } from './api.js'
import AudiencePicker from './AudiencePicker.jsx'
import RomaniaMap from '../../map3d/RomaniaMap.jsx'
import { makeClips } from '../hittok/clipuri.js'
import { startShow } from '../live/live.js'
import Room from '../live/Room.jsx'
import { EVERYONE } from './options.js'
import Results from './Results.jsx'
import SongPicker from './SongPicker.jsx'
import SongView from './SongView.jsx'
import './producer.css'

export default function ProducerPage() {
  const [song, setSong] = useState(null)
  const [audioUrl, setAudioUrl] = useState(null)
  const [busyWith, setBusyWith] = useState(null)
  const [target, setTarget] = useState(EVERYONE)
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  // Harta stă la #harta, ca butonul Înapoi al browserului să ducă la rezultate.
  const [onMap, setOnMap] = useState(window.location.hash === '#harta')
  const [showNote, setShowNote] = useState('')
  const request = useRef(null)
  const runId = useRef(0)

  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl) }, [audioUrl])
  useEffect(() => () => request.current?.abort(), [])

  useEffect(() => {
    const follow = () => setOnMap(window.location.hash === '#harta')
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [])

  // Când se deschide harta, clipurile piesei apar pe telefoanele din sală.
  useEffect(() => {
    if (!onMap || !result || !song) return
    startShow({ songId: song.song_id, start: makeClips(song)[0].start, title: song.title, simId: result.sim.sim_id })
      .then(() => setShowNote(''), () => setShowNote(audioUrl ? 'Clipurile nu au ajuns pe telefoane. Deschide harta din nou.' : 'Piesele exemplu nu au sunet, deci pe telefoane nu apar clipuri. Încarcă un mp3.'))
  }, [onMap, result, song, audioUrl])

  function open(newSong, url = null) {
    runId.current += 1 // un rezultat întârziat nu mai are voie să apară la altă piesă
    setRunning(false)
    setSong(newSong)
    setAudioUrl(url)
    setResult(null)
    setError(null)
  }

  async function upload(file) {
    const controller = new AbortController()
    request.current = controller
    setError(null)
    setBusyWith(file.name.replace(/\.[^.]+$/, ''))
    try {
      const analysis = await analyzeSong(file, controller.signal)
      open(analysis, URL.createObjectURL(file))
    } catch (e) {
      if (e.name !== 'AbortError') setError(e.message)
    } finally {
      if (request.current === controller) setBusyWith(null)
    }
  }

  async function run() {
    if (running) return
    const id = ++runId.current
    setRunning(true)
    setError(null)
    setResult(null)
    try {
      const sim = await simulate(song.song_id, target)
      if (id === runId.current) setResult({ sim, target })
    } catch (e) {
      if (id === runId.current) setError(e.message)
    } finally {
      if (id === runId.current) setRunning(false)
    }
  }

  if (!song) {
    return (
      <main className="producer start">
        <div className="start-top">
          <div>
            <h1>Află cum prinde piesa înainte s-o lansezi</h1>
            <p className="lead">O ascultă 10.000 de români virtuali, timp de 30 de zile simulate.</p>
          </div>
          <Room />
        </div>
        <SongPicker busyWith={busyWith} error={error} onFile={upload} onReady={(s) => open(s)}
          onCancel={() => request.current?.abort()} />
      </main>
    )
  }

  if (onMap && result) {
    return (
      <main className="producer">
        <div className="map-top">
          <h1>{song.title}</h1>
          <a className="button" href="#rezultate">Înapoi la rezultate</a>
        </div>
        <Room actions note={showNote} />
        <RomaniaMap key={result.sim.sim_id} seed={result.sim.seed} initialSimulation={result.sim} />
      </main>
    )
  }

  return (
    <main className="producer">
      <SongView song={song} audioUrl={audioUrl} onChange={() => open(null)} />
      {/* Cât rulează simularea, piesa și publicul rămân cele pentru care vine rezultatul. */}
      <div inert={running}>
        <AudiencePicker target={target} onChange={(t) => { setTarget(t); setResult(null) }} />
      </div>
      <div className="go">
        <button type="button" className="primary" onClick={run} aria-disabled={running || undefined}>
          {running ? 'Simulăm 30 de zile…' : 'Simulează'}
        </button>
        {error && <p className="error" role="alert">{error}</p>}
      </div>
      {result && <Results song={song} {...result} />}
    </main>
  )
}
