import { useEffect, useRef } from 'react'
import { mountHitTok } from './hittok'
import './hittok.css'

// <HitTok title="Cenușă" artist="Roxen" analysis={analysis} audioUrl={url} onAction={(e) => ...} />
// Părintele trebuie să aibă înălțime: telefonul se micșorează ca să încapă.
export default function HitTok({ title, artist, analysis, audioUrl, cut, posts, me, message, onAction }) {
  const root = useRef(null), phone = useRef(null), action = useRef(onAction)
  useEffect(() => { action.current = onAction })
  useEffect(() => {
    const tok = phone.current = mountHitTok(root.current, { title, artist, analysis, audioUrl, cut, posts, me, onAction: (e) => action.current?.(e) })
    return () => tok.destroy()
  }, [title, artist, analysis, audioUrl, cut, posts, me])
  useEffect(() => { if (message) phone.current?.say(message) }, [message])
  return <div ref={root} style={{ height: '100%', display: 'grid', placeContent: 'center' }} />
}
