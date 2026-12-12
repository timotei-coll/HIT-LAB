import { useEffect, useRef, useState } from 'react'
import { clock } from './options.js'

const READY = Object.values(
  import.meta.glob('../../../data/examples/*.json', { eager: true, import: 'default' }),
)

function Waiting({ name, onCancel }) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="drop waiting">
      <div className="pulse" aria-hidden="true">
        {Array.from({ length: 24 }, (_, i) => <i key={i} style={{ '--i': i }} />)}
      </div>
      <p role="status"><strong>Ascultăm „{name}”</strong></p>
      <p className="quiet">Căutăm ritmul, vocea și refrenul. De obicei durează cam un minut.</p>
      <p className="quiet"><span className="num">{clock(seconds)}</span></p>
      <button type="button" onClick={onCancel}>Renunță</button>
    </div>
  )
}

export default function SongPicker({ busyWith, error, onFile, onReady, onCancel }) {
  const input = useRef(null)
  const [over, setOver] = useState(false)

  if (busyWith) return <Waiting name={busyWith} onCancel={onCancel} />

  function drop(event) {
    event.preventDefault()
    setOver(false)
    const file = event.dataTransfer.files[0]
    if (file) onFile(file)
  }

  return (
    <div className="picker">
      <div
        className={over ? 'drop over' : 'drop'}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
      >
        <p><strong>Trage piesa aici</strong></p>
        <p className="quiet">MP3 sau WAV, cel mult 30 MB și 10 minute</p>
        <button type="button" className="primary" onClick={() => input.current.click()}>Alege fișierul</button>
        <input
          ref={input} type="file" accept=".mp3,.wav,audio/mpeg,audio/wav" hidden
          onChange={(e) => { const file = e.target.files[0]; e.target.value = ''; if (file) onFile(file) }}
        />
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="ready">
        <p className="quiet">Sau pornește cu o piesă deja analizată</p>
        {READY.map((song) => (
          <button type="button" key={song.song_id} onClick={() => onReady(song)}>{song.title}</button>
        ))}
      </div>
    </div>
  )
}
