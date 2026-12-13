import { useEffect, useRef, useState } from 'react'

import { runWhatIf } from './mapApi.js'

const REASON_LABELS = {
  intro_too_long: 'Intro too long',
  low_energy: 'Low energy',
  not_my_genre: 'Not my genre',
  too_repetitive: 'Too repetitive',
}

function formatTime(seconds) {
  if (seconds == null) return '--'

  const minutes = Math.floor(seconds / 60)
  const rest = Math.round(seconds % 60)

  return `${minutes}:${String(rest).padStart(2, '0')}`
}

function Delta({ before, after, unit = '', lowerIsBetter = false }) {
  if (before == null || after == null) return null

  const diff = Math.round((after - before) * 10) / 10

  if (diff === 0) {
    return <span className="whatif-delta same">±0{unit}</span>
  }

  const better = lowerIsBetter ? diff < 0 : diff > 0

  return (
    <span className={`whatif-delta ${better ? 'better' : 'worse'}`}>
      {diff > 0 ? '+' : ''}
      {diff}
      {unit}
    </span>
  )
}

// Short verdict for this audience. The Hit Score decides first;
// if it barely moves, the share reaching the chorus decides.
function verdict(original, whatif) {
  const score = whatif.hit_score - original.hit_score
  const reach = (whatif.reach_chorus ?? 0) - (original.reach_chorus ?? 0)

  if (score >= 1) return ['better', 'Better for this audience']
  if (score <= -1) return ['worse', 'Worse for this audience']
  if (reach >= 2) {
    return ['better', 'Slightly better: more listeners reach the chorus']
  }
  if (reach <= -2) {
    return ['worse', 'Slightly worse: fewer listeners reach the chorus']
  }
  return ['same', 'About the same for this audience']
}

export default function WhatIfPanel({ simId }) {
  const [data, setData] = useState(null)
  const [introEnd, setIntroEnd] = useState(null)
  const [chorusStart, setChorusStart] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const requestId = useRef(0)

  function load(intro, chorus) {
    const id = ++requestId.current

    setLoading(true)
    setError(null)

    runWhatIf(simId, intro, chorus)
      .then((result) => {
        if (id !== requestId.current) return

        setData(result)
        setIntroEnd(result.whatif.intro_end)
        setChorusStart(result.whatif.chorus_start)
      })
      .catch(() => {
        if (id !== requestId.current) return

        setError('What-if is not available for this song.')
      })
      .finally(() => {
        if (id === requestId.current) setLoading(false)
      })
  }

  // First call without markers returns the original structure.
  // The panel is keyed by sim_id, so this runs once per simulation.
  useEffect(() => {
    const id = ++requestId.current

    runWhatIf(simId)
      .then((result) => {
        if (id !== requestId.current) return

        setData(result)
        setIntroEnd(result.whatif.intro_end)
        setChorusStart(result.whatif.chorus_start)
      })
      .catch(() => {
        if (id === requestId.current) {
          setError('What-if is not available for this song.')
        }
      })
      .finally(() => {
        if (id === requestId.current) setLoading(false)
      })
  }, [simId])

  if (!data) {
    return (
      <div className="whatif">
        <h4>What-if: song structure</h4>
        <p>{error ?? 'Loading...'}</p>
      </div>
    )
  }

  const { original, whatif, duration } = data
  const percent = (value) => `${(100 * value) / duration}%`

  function commit() {
    load(introEnd, chorusStart)
  }

  function reset() {
    load(original.intro_end, original.chorus_start)
  }

  const reasons = Object.keys(REASON_LABELS)
  const [verdictClass, verdictText] = verdict(original, whatif)

  return (
    <div className="whatif">
      <div className="whatif-header">
        <h4>What-if: move the intro and the chorus</h4>
        <button onClick={reset} disabled={loading}>
          Reset
        </button>
      </div>

      <div className="whatif-track">
        <div
          className="whatif-zone intro"
          style={{ width: percent(introEnd) }}
        />
        <div
          className="whatif-zone chorus"
          style={{ left: percent(chorusStart) }}
        />

        <div
          className="whatif-ghost intro"
          style={{ left: percent(original.intro_end) }}
          title="Original intro end"
        />
        <div
          className="whatif-ghost chorus"
          style={{ left: percent(original.chorus_start) }}
          title="Original chorus start"
        />

        <input
          type="range"
          className="intro"
          aria-label="Intro end"
          min={0}
          max={duration}
          step={0.5}
          value={introEnd}
          disabled={loading}
          onChange={(event) =>
            setIntroEnd(
              Math.min(Number(event.target.value), chorusStart)
            )
          }
          onPointerUp={commit}
          onKeyUp={commit}
        />
        <input
          type="range"
          className="chorus"
          aria-label="Chorus start"
          min={0}
          max={duration - 1}
          step={0.5}
          value={chorusStart}
          disabled={loading}
          onChange={(event) => {
            const value = Number(event.target.value)
            setChorusStart(value)
            setIntroEnd((intro) => Math.min(intro, value))
          }}
          onPointerUp={commit}
          onKeyUp={commit}
        />
      </div>

      <div className="whatif-legend">
        <span className="intro">
          Intro ends: <strong>{formatTime(introEnd)}</strong>{' '}
          (was {formatTime(original.intro_end)})
        </span>
        <span className="chorus">
          Chorus starts: <strong>{formatTime(chorusStart)}</strong>{' '}
          (was {formatTime(original.chorus_start)})
        </span>
        <span>Length: {formatTime(duration)}</span>
      </div>

      {error && <p className="map-error">{error}</p>}

      <p className={`whatif-verdict ${verdictClass}`}>{verdictText}</p>

      <div className={`whatif-results ${loading ? 'loading' : ''}`}>
        <div className="whatif-main">
          <span>Listeners who reach the chorus</span>
          <strong>
            {original.reach_chorus}% → {whatif.reach_chorus}%
          </strong>
          <Delta
            before={original.reach_chorus}
            after={whatif.reach_chorus}
            unit=" pp"
          />
        </div>

        <div>
          <span>Hit Score (avg of 3 runs)</span>
          <strong>
            {original.hit_score} → {whatif.hit_score}
          </strong>
          <Delta before={original.hit_score} after={whatif.hit_score} />
        </div>

        <div>
          <span>Skip rate</span>
          <strong>
            {original.skip_rate}% → {whatif.skip_rate}%
          </strong>
          <Delta
            before={original.skip_rate}
            after={whatif.skip_rate}
            unit=" pp"
            lowerIsBetter
          />
        </div>
      </div>

      {whatif.completion_80 != null && (
        <div className="whatif-benchmark">
          <span>
            Listen past 80% of the song:{' '}
            <strong>
              {original.completion_80}% → {whatif.completion_80}%
            </strong>{' '}
            <Delta
              before={original.completion_80}
              after={whatif.completion_80}
              unit=" pp"
            />
          </span>

          {data.benchmark && (
            <span className="whatif-benchmark-ref">
              Real songs on Deezer: median {data.benchmark.median}%
              {' '}(most between {data.benchmark.p10}% and{' '}
              {data.benchmark.p90}%, {data.benchmark.songs} songs)
            </span>
          )}
        </div>
      )}

      <table className="whatif-reasons">
        <thead>
          <tr>
            <th>Skip reason</th>
            <th>Original</th>
            <th>What-if</th>
          </tr>
        </thead>
        <tbody>
          {reasons.map((reason) => (
            <tr key={reason}>
              <td>{REASON_LABELS[reason]}</td>
              <td>{original.reasons[reason] ?? 0}</td>
              <td>
                {whatif.reasons[reason] ?? 0}{' '}
                <Delta
                  before={original.reasons[reason] ?? 0}
                  after={whatif.reasons[reason] ?? 0}
                  lowerIsBetter
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="whatif-note">
        {loading
          ? 'Re-running the same audience...'
          : 'Same audience and seeds. Only the structure markers move; the audio itself is not edited.'}
        {data.benchmark &&
          ` Reference: ${data.benchmark.source}, other country and year — orientation only, not a validation.`}
      </p>
    </div>
  )
}
