
export const STATE_COLORS = [
  '#64748b', // Unexposed
  '#ef4444', // Skipped
  '#ffffff', // Listened
  '#ec4899', // Loved
]

export const STATE_LABELS = [
  'Unexposed',
  'Skipped',
  'Listened',
  'Loved',
]

export function getPolygons(geometry) {
  if (geometry.type === 'Polygon') {
    return [geometry.coordinates]
  }

  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates
  }

  return []
}

export function createProjection(
  geography,
  width,
  height,
  padding = 25
) {
  let minLon = Infinity
  let maxLon = -Infinity
  let minLat = Infinity
  let maxLat = -Infinity

  for (const feature of geography.features) {
    for (const polygon of getPolygons(feature.geometry)) {
      for (const ring of polygon) {
        for (const [lon, lat] of ring) {
          minLon = Math.min(minLon, lon)
          maxLon = Math.max(maxLon, lon)
          minLat = Math.min(minLat, lat)
          maxLat = Math.max(maxLat, lat)
        }
      }
    }
  }

  const middleLat = (minLat + maxLat) / 2

  const correction = Math.cos(
    middleLat * Math.PI / 180
  )

  const mapWidth = (maxLon - minLon) * correction
  const mapHeight = maxLat - minLat

  const scale = Math.min(
    (width - padding * 2) / mapWidth,
    (height - padding * 2) / mapHeight
  )

  const offsetX = (width - mapWidth * scale) / 2
  const offsetY = (height - mapHeight * scale) / 2

  return function project(lon, lat) {
    return [
      offsetX + (lon - minLon) * correction * scale,
      offsetY + (maxLat - lat) * scale,
    ]
  }
}

export function decodeStates(encoded) {
  return Uint8Array.from(
    atob(encoded),
    character => character.charCodeAt(0)
  )
}

export function countStates(states) {
  const counts = [0, 0, 0, 0]

  for (const state of states) {
    if (state < 4) {
      counts[state]++
    }
  }

  return counts
}
