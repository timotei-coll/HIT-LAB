import { useEffect, useRef } from 'react'
import { createProjection } from '../../map3d/mapUtils.js'
import { makeLines } from './lines.js'
import { watchCrowd } from './live.js'

const WIDTH = 1000, HEIGHT = 700 // ca in MapCanvas

// Peste harta: liniile subtiri ale botilor, din simulare, si cele aurii ale oamenilor din sala, live.
export default function CrowdLines({ geography, population, shares, day }) {
  const canvas = useRef(null), lines = useRef(null)

  useEffect(() => {
    const project = createProjection(geography, WIDTH, HEIGHT)
    const drawn = lines.current = makeLines((i) => project(population.lon[i], population.lat[i]))
    const live = watchCrowd((m) => {
      if (m.type === 'state') drawn.people(m.people)
      if (m.type === 'join') drawn.person(m.person)
      if (m.type === 'action') drawn.crowd(m)
      if (m.type === 'reset') drawn.clear()
    })
    const c = canvas.current, g = c.getContext('2d')
    let frame
    const draw = (now) => {
      frame = requestAnimationFrame(draw)
      const w = Math.round(c.clientWidth * devicePixelRatio), h = Math.round(w * HEIGHT / WIDTH)
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h }
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, w, h)
      g.scale(w / WIDTH, w / WIDTH)
      drawn.draw(g, now)
    }
    frame = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(frame); live.close() }
  }, [geography, population])

  useEffect(() => {
    if (day == null || !shares) return
    const timers = shares.filter((s) => s[0] === day).slice(0, 40).map((s, i) => setTimeout(() => lines.current?.bot(s[1], s[2]), i * 8))
    return () => timers.forEach(clearTimeout)
  }, [day, shares])

  return <canvas ref={canvas} className="crowd-lines" aria-hidden="true" />
}
