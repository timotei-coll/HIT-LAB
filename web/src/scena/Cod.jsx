import { useEffect, useMemo, useRef, useState } from 'react'
import { rnd } from '../hittok/personaje.js'
import { makeQr } from '../jury/qr.js'

const QUIET = 4, FLY = 1.7, SPREAD = 1.9, PAPER = 0.25 // marginea alba a codului; cat zboara o lumina; in cat timp pleaca toate; pauza pana apare foaia

/** Codul QR din colt: lumini de pe harta zboara si se aseaza, una cate una, in patratelele lui. Apoi codul devine alb-negru, ca sa se poata scana. */
export default function Cod({ url, tara }) {
  const box = useRef(null), sky = useRef(null), [done, setDone] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const { cells, size, path } = useMemo(() => {
    const m = makeQr(url), list = []
    m.forEach((row, y) => row.forEach((dark, x) => { if (dark) list.push([x + QUIET, y + QUIET]) }))
    return { cells: list, size: m.length + QUIET * 2, path: list.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('') }
  }, [url])

  useEffect(() => {
    const c = sky.current
    if (!c || done) return
    const g = c.getContext('2d'), ratio = Math.min(devicePixelRatio, 1.5), r = box.current.getBoundingClientRect(), cell = r.width / size
    c.width = innerWidth * ratio; c.height = innerHeight * ratio
    const dot = document.createElement('canvas'), d = dot.getContext('2d'), glow = d.createRadialGradient(16, 16, 0, 16, 16, 16)
    dot.width = dot.height = 32
    for (const [at, color] of [[0, 'rgba(255,244,220,1)'], [0.18, 'rgba(255,196,110,.9)'], [0.5, 'rgba(255,160,70,.22)'], [1, 'rgba(255,140,50,0)']]) glow.addColorStop(at, color)
    d.fillStyle = glow; d.fillRect(0, 0, 32, 32)
    const lights = cells.map(([x, y], i) => {
      const p = tara.screen(Math.floor(rnd(i + 0.5) * 10000)), to = [r.left + (x + 0.5) * cell, r.top + (y + 0.5) * cell]
      return { from: [p.x, p.y], to, bend: [(p.x + to[0]) / 2 + (rnd(i * 3) - 0.5) * 260, Math.min(p.y, to[1]) - 40 - rnd(i * 5) * 130], wait: rnd(i * 7 + 1) * SPREAD, size: 5 + rnd(i * 11) * 7 }
    })
    let frame
    const t0 = performance.now() + 350
    const draw = () => {
      const t = (performance.now() - t0) / 1000
      g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight)
      g.globalCompositeOperation = 'lighter'
      for (const l of lights) {
        const k = (t - l.wait) / FLY
        if (k <= 0) continue
        if (k >= 1) { // asezata: un patratel cald, cu o licarire la sosire
          const spark = Math.exp(-(k - 1) * FLY * 5)
          g.globalAlpha = 0.72 + 0.28 * spark; g.fillStyle = '#f3b465'; g.fillRect(l.to[0] - cell * 0.42, l.to[1] - cell * 0.42, cell * 0.84, cell * 0.84)
          if (spark > 0.05) { g.globalAlpha = spark; g.drawImage(dot, l.to[0] - 8, l.to[1] - 8, 16, 16) }
          continue
        }
        const e = k * k * (3 - 2 * k), a = 1 - e, x = a * a * l.from[0] + 2 * a * e * l.bend[0] + e * e * l.to[0], y = a * a * l.from[1] + 2 * a * e * l.bend[1] + e * e * l.to[1], s = l.size * (1 - 0.35 * e)
        g.globalAlpha = Math.min(1, k * 5) * 0.85; g.drawImage(dot, x - s, y - s, s * 2, s * 2)
      }
      g.globalAlpha = 1
      if (t > SPREAD + FLY + PAPER) return setDone(true)
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [cells, size, tara, done])

  return (
    <>
      <canvas ref={sky} className="lumini" data-gata={done || undefined} aria-hidden="true" />
      <div ref={box} className="cod" data-gata={done || undefined}><svg viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label={`Cod QR către ${url}`}><path d={path} /></svg></div>
    </>
  )
}
