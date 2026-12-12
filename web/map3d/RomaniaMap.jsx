
import { useState, useEffect, useMemo, useRef } from 'react'

import MapCanvas from './MapCanvas.jsx'
import MapControls from './MapControls.jsx'
import AgentChat from './AgentChat.jsx'
import CrowdLines from '../src/live/CrowdLines.jsx'

import {
  getGeography,
  getPopulation,
  startSimulation,
  getSimulation,
  getAgent,
} from './mapApi.js'

import {
  decodeStates,
  countStates,
  STATE_LABELS,
} from './mapUtils.js'

import './map.css'

export default function RomaniaMap({
  songId = '4909b897cd72',
  seed = 42,
  // Set by the producer panel: show this result instead of running a new one.
  initialSimulation = null,
}) {
  const [geography, setGeography] = useState(null)
  const [population, setPopulation] = useState(null)
  const [simulation, setSimulation] = useState(initialSimulation)

  const [day, setDay] = useState(0)
  const [playing, setPlaying] = useState(
    initialSimulation !== null
  )

  const [selectedAgent, setSelectedAgent] = useState(null)
  const [agentDetails, setAgentDetails] = useState(null)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const agentRequest = useRef(0)

  useEffect(() => {
    let cancelled = false

    Promise.all([
      getGeography(),
      getPopulation(seed),
    ])
      .then(([geo, pop]) => {
        if (cancelled) return

        setGeography(geo)
        setPopulation(pop)
      })
      .catch(err => {
        if (!cancelled) setError(err.message)
      })

    return () => {
      cancelled = true
    }
  }, [seed])

  async function runSimulation() {
    setLoading(true)
    setError(null)
    setPlaying(false)
    setDay(0)
    setSelectedAgent(null)
    setAgentDetails(null)
    setSimulation(null)

    agentRequest.current++

    try {
      const result = await startSimulation(
        songId,
        seed
      )

      const data = await getSimulation(
        result.sim_id
      )

      setSimulation(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const frames = useMemo(() => {
    if (!simulation) return []

    return simulation.states.map(decodeStates)
  }, [simulation])

  const states = useMemo(() => {
    if (frames.length > 0) {
      return frames[day]
    }

    return new Uint8Array(
      population?.n_agents ?? 0
    )
  }, [frames, day, population])

  const counts = useMemo(() => {
    return countStates(states)
  }, [states])

  const maxDay = simulation?.n_days ?? 30

  useEffect(() => {
    if (!playing || !simulation) return

    const timer = setInterval(() => {
      setDay(previous =>
        Math.min(maxDay, previous + 1)
      )
    }, 350)

    return () => clearInterval(timer)
  }, [playing, simulation, maxDay])

  async function selectAgent(id) {
    const requestId = ++agentRequest.current

    setSelectedAgent(id)
    setAgentDetails(null)

    if (id == null || !simulation) return

    try {
      const details = await getAgent(
        id,
        simulation.sim_id
      )

      if (requestId === agentRequest.current) {
        setAgentDetails(details)
      }
    } catch (err) {
      if (requestId === agentRequest.current) {
        setError(err.message)
      }
    }
  }

  if (!geography || !population) {
    return (
      <div className="hit-map">
        <h2>HIT LAB</h2>

        <p>
          {error ?? 'Loading Romania map...'}
        </p>
      </div>
    )
  }

  return (
    <div className="hit-map">

      <div className="map-header">
        <div>
          <h2>HIT LAB</h2>
          <p>Romania Audience Simulation</p>
        </div>

        {!initialSimulation && (
          <button
            onClick={runSimulation}
            disabled={loading}
          >
            {loading
              ? 'Simulating...'
              : 'Run Simulation'}
          </button>
        )}
      </div>

      {error && (
        <p className="map-error">{error}</p>
      )}

      <div className="map-stats">

        <div>
          <span>Agents</span>
          <strong>
            {population.n_agents.toLocaleString()}
          </strong>
        </div>

        <div>
          <span>Final Hit Score</span>
          <strong>
            {simulation?.summary.hit_score ?? '--'}
          </strong>
        </div>

        <div>
          <span>Score Range</span>
          <strong>
            {simulation?.summary.hit_score_range
              ?.join(' - ') ?? '--'}
          </strong>
        </div>

      </div>

      <div className="map-stage">
      <MapCanvas
        geography={geography}
        population={population}
        states={states}
        selectedAgent={selectedAgent}
        onSelectAgent={selectAgent}
      />
      <CrowdLines
        geography={geography}
        population={population}
        shares={simulation?.shares}
        day={playing ? day : null}
      />
      </div>

      {simulation && (
        <MapControls
          day={day}
          setDay={setDay}
          playing={playing && day < maxDay}
          setPlaying={setPlaying}
          counts={counts}
          maxDay={maxDay}
        />
      )}

      {selectedAgent !== null && (
        <div className="agent-details">

          <h3>
            {agentDetails?.name ?? `Agent #${selectedAgent}`}
            {agentDetails?.name && (
              <span className="agent-id"> #{selectedAgent}</span>
            )}
          </h3>

          <p>
            County: {population.county[selectedAgent]}
          </p>

          <p>
            Day {day} state:{' '}
            {STATE_LABELS[states[selectedAgent]]}
          </p>

          {agentDetails && (
            <>
              <p>Age: {agentDetails.age}</p>
              <p>Sex: {agentDetails.sex}</p>

              <p>
                Genres: {agentDetails.genres.join(', ')}
              </p>

              <p>
                Platforms: {agentDetails.platforms.join(', ')}
              </p>

              <p>
                Friends: {agentDetails.friends.length}
              </p>

              <h4>Final simulation details</h4>

              <p>
                Final state:{' '}
                {STATE_LABELS[agentDetails.state]}
              </p>

              <p>
                Day heard:{' '}
                {agentDetails.day_heard ?? 'Never'}
              </p>

              <p>
                Skip second:{' '}
                {agentDetails.skip_second?.toFixed(1) ?? '--'}
              </p>

              <p>
                Reason: {agentDetails.reason ?? '--'}
              </p>
              <p>
  Heard from: {agentDetails.heard_from == null
    ? 'Direct exposure'
    : `Agent #${agentDetails.heard_from}`}
</p>

<p>
  Tired day: {agentDetails.tired_day ?? 'Not tired'}
</p>
            </>
          )}

          {simulation && (
            <AgentChat
              key={`${simulation.sim_id}:${selectedAgent}`}
              agentId={selectedAgent}
              agentName={agentDetails?.name}
              simId={simulation.sim_id}
            />
          )}

          <button onClick={() => selectAgent(null)}>
            Close
          </button>

        </div>
      )}

      <p className="map-disclaimer">
        Synthetic audience simulation — not a prediction
        of commercial success.
      </p>

      <p className="map-disclaimer">
        Boundaries: World Bank / geoBoundaries, CC BY 4.0.
        Population: INS / Eurostat.
      </p>

    </div>
  )
}
