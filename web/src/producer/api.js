const OFFLINE = 'Serverul nu răspunde. Verifică dacă e pornit, apoi încearcă din nou.'

async function request(path, options) {
  let response
  try {
    response = await fetch(path, options)
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error(OFFLINE, { cause: error })
  }
  const body = await response.json().catch(() => null)
  if (response.ok && body) return body
  // Erorile noastre au un mesaj scris pentru utilizator. Restul înseamnă server oprit sau stricat.
  const message = body?.detail?.message
  throw new Error(message ?? (response.status === 422 ? 'Serverul nu a acceptat alegerile. Verifică publicul.' : OFFLINE))
}

export function analyzeSong(file, signal) {
  const form = new FormData()
  form.append('file', file)
  return request('/api/analyze', { method: 'POST', body: form, signal })
}

export async function simulate(songId, target, seed = 42) {
  const { sim_id: simId } = await request('/api/simulate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ song_id: songId, target, seed }),
  })
  return request(`/api/sim/${simId}`)
}

/** Acelasi public, cu sfarsitul intro-ului si inceputul refrenului mutate. Fara ele: piesa asa cum e. */
export function whatIf(simId, introEnd = null, chorusStart = null) {
  return request('/api/simulate/whatif', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sim_id: simId, intro_end: introEnd, chorus_start: chorusStart }),
  })
}

/** Un om simulat, cu ce a facut cu piesa in simularea asta. */
export const getPerson = (id, simId) => request(`/api/agent/${id}?sim_id=${encodeURIComponent(simId)}`)

/** O intrebare pentru el. history = [{ role: 'user' | 'assistant', text }] */
export function askPerson(id, simId, question, history) {
  return request(`/api/agent/${id}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sim_id: simId, question, history }),
  })
}
