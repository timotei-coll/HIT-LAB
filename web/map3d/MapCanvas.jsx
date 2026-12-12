
import { useEffect, useRef, useMemo } from 'react'

import {
  createProjection,
  getPolygons,
  STATE_COLORS,
} from './mapUtils.js'

const WIDTH = 1000
const HEIGHT = 700

export default function MapCanvas({
  geography,
  population,
  states,
  selectedAgent,
  onSelectAgent,
}) {
  const canvasRef = useRef(null)

  const project = useMemo(() => {
    return createProjection(
      geography,
      WIDTH,
      HEIGHT
    )
  }, [geography])

  const positions = useMemo(() => {
    return population.lon.map((lon, i) =>
      project(lon, population.lat[i])
    )
  }, [population, project])

  const background = useMemo(() => {
    const canvas = document.createElement('canvas')

    canvas.width = WIDTH
    canvas.height = HEIGHT

    const ctx = canvas.getContext('2d')

    ctx.fillStyle = '#090d18'
    ctx.fillRect(0, 0, WIDTH, HEIGHT)

    // Draw county boundaries.
    for (const feature of geography.features) {
      ctx.beginPath()

      for (const polygon of getPolygons(
        feature.geometry
      )) {
        for (const ring of polygon) {
          ring.forEach(([lon, lat], index) => {
            const [x, y] = project(lon, lat)

            if (index === 0) {
              ctx.moveTo(x, y)
            } else {
              ctx.lineTo(x, y)
            }
          })

          ctx.closePath()
        }
      }

      ctx.fillStyle = '#172033'
      ctx.fill('evenodd')

      ctx.strokeStyle = '#475569'
      ctx.lineWidth = 0.8
      ctx.stroke()
    }

    return canvas
  }, [geography, project])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')

    ctx.clearRect(0, 0, WIDTH, HEIGHT)
    ctx.drawImage(background, 0, 0)

    // Draw agents grouped by state.
    for (let state = 0; state < 4; state++) {
      ctx.fillStyle = STATE_COLORS[state]
      ctx.globalAlpha = state === 0 ? 0.5 : 1

      const radius = state === 3 ? 2.2 : 1.4

      ctx.beginPath()

      for (let i = 0; i < positions.length; i++) {
        if ((states?.[i] ?? 0) !== state) {
          continue
        }

        const [x, y] = positions[i]

        ctx.moveTo(x + radius, y)
        ctx.arc(x, y, radius, 0, Math.PI * 2)
      }

      ctx.fill()
    }

    ctx.globalAlpha = 1

    // Highlight the selected agent.
    if (
      selectedAgent != null &&
      positions[selectedAgent]
    ) {
      const [x, y] = positions[selectedAgent]

      ctx.beginPath()
      ctx.arc(x, y, 7, 0, Math.PI * 2)

      ctx.strokeStyle = '#facc15'
      ctx.lineWidth = 2
      ctx.stroke()
    }
  }, [background, positions, states, selectedAgent])

  function handleClick(event) {
    const rect =
      canvasRef.current.getBoundingClientRect()

    const x =
      (event.clientX - rect.left) *
      WIDTH / rect.width

    const y =
      (event.clientY - rect.top) *
      HEIGHT / rect.height

    let closest = null
    let bestDistance = 64

    for (let i = 0; i < positions.length; i++) {
      const [px, py] = positions[i]

      const distance =
        (px - x) ** 2 + (py - y) ** 2

      if (distance < bestDistance) {
        bestDistance = distance
        closest = i
      }
    }

    onSelectAgent?.(closest)
  }

  return (
    <canvas
      ref={canvasRef}
      width={WIDTH}
      height={HEIGHT}
      onClick={handleClick}
      style={{
        width: '100%',
        height: 'auto',
        display: 'block',
        cursor: 'crosshair',
        borderRadius: '8px',
      }}
    />
  )
}
