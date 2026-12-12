import { useEffect, useState } from 'react'
import { makeQrSvg } from '../jury/qr.js'
import { TEXT, crowdLink, resetCrowd, watchCrowd } from './live.js'
import './room.css'

// Codul QR si cati oameni au intrat. Pe harta arata si ce fac ei. Nu schimba Hit Score-ul.
export default function Room({ actions = false, note }) {
  const [link, setLink] = useState(null)
  const [people, setPeople] = useState([])
  const [count, setCount] = useState(null)
  const [last, setLast] = useState('')

  useEffect(() => {
    crowdLink().then(setLink, () => {})
    const live = watchCrowd((m) => {
      if (m.type === 'state') { setPeople(m.people.map((p) => p.id)); setCount(m); setLast('') }
      if (m.type === 'join') setPeople((ids) => (ids.includes(m.person.id) ? ids : [...ids, m.person.id]))
      if (m.type === 'action') { setCount(m); if (TEXT[m.action]) setLast(`${m.person.nickname} ${TEXT[m.action]}`) }
      if (m.type === 'reset') { setPeople([]); setCount(null); setLast('') }
    })
    return () => live.close()
  }, [])

  const n = people.length, t = count?.totals, trend = count?.trend ?? 0
  return (
    <aside className="room" aria-label="Sala">
      {link && <a className="room-qr" href={link.url} target="_blank" rel="noreferrer" aria-label="Deschide pagina de telefon" dangerouslySetInnerHTML={{ __html: makeQrSvg(link.url, 2) }} />}
      <div>
        <p className="room-count"><strong key={n}>{n}</strong> {n === 1 ? 'om în sală' : 'oameni în sală'}</p>
        {actions && t && (
          <>
            <p className="room-trend" data-way={Math.sign(trend)}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ transform: `rotate(${-65 * trend}deg)` }} aria-hidden="true"><path d="M3 12h17M14 6l6 6-6 6" /></svg>
              {trend > 0 ? 'Sala o împinge în sus' : trend < 0 ? 'Sala o trage în jos' : 'Sala încă ascultă'}
            </p>
            <p className="room-totals">Like-uri {t.like}, reposturi {t.repost}, trimiteri {t.share}. Boți la care a ajuns: {count.reached}.</p>
            <p className="room-last" role="status">{last}</p>
          </>
        )}
        {note && <p className="room-last">{note}</p>}
        {n > 0 && <button type="button" onClick={() => { if (confirm('Ștergi toți oamenii din sală?')) resetCrowd() }}>Golește sala</button>}
      </div>
    </aside>
  )
}
