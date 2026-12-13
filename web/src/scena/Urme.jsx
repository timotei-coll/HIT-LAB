import { useEffect, useRef, useState } from 'react'
import { TEXT, watchCrowd } from '../live/live.js'

const KEEP = 5, AT = { dance: 'la dans', story: 'la poveste', joke: 'la glumă' }

/** In colt, ce face sala: se scrie clar, apoi ramane doar o urma, ca o creta stearsa cu mana. */
export default function Urme({ on, shown, place }) {
  const [list, setList] = useState([]), next = useRef(0)
  useEffect(() => {
    if (!on) return
    const live = watchCrowd((m) => {
      if (m.type === 'action' && TEXT[m.action]) setList((all) => [{ id: next.current++, who: m.person.nickname, what: `${TEXT[m.action]} ${AT[m.clip]}` }, ...all].slice(0, KEEP))
      if (m.type === 'reset') setList([])
    })
    return () => live.close()
  }, [on])
  return <ul className="urme" data-on={shown || undefined} data-la={place} aria-label="Ce face sala">{list.map((u) => <li key={u.id}><b>{u.who}</b> {u.what}</li>)}</ul>
}
