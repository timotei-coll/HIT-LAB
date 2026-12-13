import { useEffect, useMemo, useRef, useState } from 'react'
import { makeClips } from '../hittok/clipuri.js'
import { createFeed } from './ecran.js'
import { player } from './player.js'
import { createPhone } from './telefon.js'

/** Telefonul 3D cu clipurile piesei: il face o data, il deseneaza doar cat se vede, si leaga sunetul. `turn` = clipurile se schimba singure. */
export function useScreen({ active, ready, shown, tara, piece, look, sparks = false, turn = true }) {
  const canvas = useRef(null), phone = useRef(null), feed = useRef(null), since = useRef(0)
  const [sound, setSound] = useState(false), [mute, setMute] = useState(false)
  const clips = useMemo(() => makeClips(piece.song), [piece]), start = clips[0].start

  useEffect(() => {
    if (!ready) return
    const p = phone.current = createPhone(canvas.current, { look, sparks }), f = feed.current = createFeed(clips, piece)
    p.show(f.canvas); f.draw(0); p.draw(true)
    return () => { p.destroy(); phone.current = feed.current = null }
  }, [ready, clips, piece, look, sparks])
  useEffect(() => {
    if (!active) return
    phone.current.empty(); phone.current.draw()
    return () => { player.pause(); setSound(false) }
  }, [active])
  useEffect(() => { // sub video nu se deseneaza nimic
    if (!active || !shown) return
    const p = phone.current, f = feed.current, gap = tara.weak ? 60 : 30 // clipul se redeseneaza de ~30 de ori pe secunda, ca pe telefon
    let frame, last = 0
    since.current = performance.now()
    p.open()
    const draw = (now) => {
      frame = requestAnimationFrame(draw)
      const heard = !player.el.paused, t = heard ? player.el.currentTime - start : (performance.now() - since.current) / 1000
      if (t >= f.seconds - 0.05) { if (turn) f.next(); since.current = performance.now(); if (heard) player.seek(start) }
      const fresh = now - last > gap
      if (fresh) { last = now; f.draw(Math.max(0, Math.min(f.seconds, t))) }
      if (heard) tara.level(player.listen().bass)
      p.draw(fresh)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [active, shown, start, tara, turn])

  function listen() {
    if (sound) { since.current = performance.now() - (player.el.currentTime - start) * 1000; player.pause(0.3); return setSound(false) }
    player.seek(start + Math.min(14, (performance.now() - since.current) / 1000))
    player.play(0.3).then(() => setSound(true), () => setMute(true))
  }
  return { canvas, phone, feed, clips, sound, mute, listen }
}
