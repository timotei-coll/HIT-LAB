import { useRef } from 'react'
import { clock, GENRES, MOODS } from './options.js'

const W = 1000
const H = 160

export function Wave({ song }) {
  const { energy, chorus, duration } = song
  const step = W / energy.length
  const x = (seconds) => (seconds / duration) * W
  const inChorus = (s) => chorus && s >= Math.floor(chorus.start) && s < chorus.end

  return (
    <figure className="wave">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img"
        aria-label={`Energia piesei pe secunde${chorus ? `, cu refrenul la ${clock(chorus.start)}` : ''}`}>
        {energy.map((value, s) => {
          const height = Math.max(3, value * (H - 8))
          return <rect key={s} className={inChorus(s) ? 'chorus' : s < song.intro_end ? 'intro' : undefined}
            x={s * step} y={(H - height) / 2} width={step * 0.64} height={height} />
        })}
      </svg>
      <div className="marks">
        {song.intro_end >= 1 && <span style={{ left: 0 }}>intro</span>}
        {chorus && <span className="chorus" style={{ left: `${(x(chorus.start) / W) * 100}%` }}>refren {clock(chorus.start)}</span>}
      </div>
    </figure>
  )
}

export default function SongView({ song, audioUrl, onChange }) {
  const audio = useRef(null)
  const { chorus } = song

  function playChorus() {
    audio.current.currentTime = chorus.start
    audio.current.play()
  }

  return (
    <section className="song" aria-labelledby="song-title">
      <header>
        <h1 id="song-title">{song.title}</h1>
        <button type="button" onClick={onChange}>Schimbă piesa</button>
      </header>

      <Wave song={song} />

      <dl className="facts">
        <div><dt>Durată</dt><dd>{clock(song.duration)}</dd></div>
        <div><dt>Ritm</dt><dd>{song.bpm ? `${Math.round(song.bpm)} BPM` : 'neclar'}</dd></div>
        <div><dt>Versurile încep</dt><dd>{clock(song.intro_end)}</dd></div>
        <div><dt>Primul refren</dt><dd>{chorus ? clock(chorus.start) : 'negăsit'}</dd></div>
        <div><dt>Gen estimat</dt><dd>{song.genre ? GENRES[song.genre] : 'necunoscut'}</dd></div>
        <div><dt>Stare estimată</dt><dd>{song.mood ? MOODS[song.mood] : 'necunoscută'}</dd></div>
      </dl>

      {audioUrl && (
        <div className="listen">
          <audio ref={audio} src={audioUrl} controls preload="metadata" />
          {chorus && <button type="button" onClick={playChorus}>Ascultă refrenul găsit</button>}
        </div>
      )}
      {chorus && song.chorus_sure === false && (
        <p className="note">Nu suntem siguri de refren. Cele două metode ale noastre au găsit momente diferite.</p>
      )}
      {song.warnings?.map((w) => <p className="note" key={w}>{w}</p>)}
    </section>
  )
}
