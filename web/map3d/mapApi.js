async function request(path, options = {}) {
  const response = await fetch(path, options)

  if (!response.ok) {
    throw new Error(`API error: ${response.status}`)
  }

  return response.json()
}

export function getGeography() {
  return request('/api/geography')
}

export function getPopulation(seed = 42) {
  return request(`/api/population?seed=${seed}`)
}

export function startSimulation(
  songId,
  seed = 42,
  target = {}
) {
  return request('/api/simulate', {
    method: 'POST',

    headers: {
      'Content-Type': 'application/json',
    },

    body: JSON.stringify({
      song_id: songId,
      seed,
      target,
    }),
  })
}

export function getSimulation(simId) {
  return request(`/api/sim/${simId}`)
}

export function getAgent(agentId, simId) {
  return request(
    `/api/agent/${agentId}?sim_id=${simId}`
  )
}

export function chatWithAgent(
  agentId,
  simId,
  question,
  history = []
) {
  return request(`/api/agent/${agentId}/chat`, {
    method: 'POST',

    headers: {
      'Content-Type': 'application/json',
    },

    body: JSON.stringify({
      sim_id: simId,
      question,
      history,
    }),
  })
}
export function runWhatIf(simId, introEnd = null, chorusStart = null) {
  return request('/api/simulate/whatif', {
    method: 'POST',

    headers: {
      'Content-Type': 'application/json',
    },

    body: JSON.stringify({
      sim_id: simId,
      intro_end: introEnd,
      chorus_start: chorusStart,
    }),
  })
}
