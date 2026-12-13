import { useEffect, useRef, useState } from 'react'

import { runWhatIf } from './mapApi.js'

const REASON_LABELS = {
  intro_too_long: 'Intro prea lung',
  low_energy: 'Energie prea mică',
  not_my_genre: 'Nu e genul lor',
  too_repetitive: 'Prea repetitivă',
}

const ERROR_TEXT =
  'Simularea „Ce-ar fi dacă” nu este disponibilă pentru această piesă.'

// Half the width of a range thumb, so the drawn markers sit
// exactly under the invisible slider thumbs.
const THUMB = 9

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
      {diff > 0 ? '▲ +' : '▼ '}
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

  if (score >= 1) return ['better', 'Mai bună pentru acest public']
  if (score <= -1) return ['worse', 'Mai slabă pentru acest public']
  if (reach >= 2) {
    return ['better', 'Puțin mai bună: mai mulți ascultători ajung la refren']
  }
  if (reach <= -2) {
    return ['worse', 'Puțin mai slabă: mai puțini ascultători ajung la refren']
  }
  return ['same', 'Cam la fel pentru acest public']
}

const VERDICT_ICONS = { better: '▲', worse: '▼', same: '●' }

function Metric({ label, before, after, unit, lowerIsBetter, main }) {
  return (
    <div className={`whatif-metric ${main ? 'main' : ''}`}>
      <span className="whatif-metric-label">{label}</span>
      <strong>
        {after}
        {unit}
      </strong>
      <span className="whatif-metric-before">
        inițial {before}
        {unit}
      </span>
      <Delta
        before={before}
        after={after}
        unit={unit === '%' ? ' pp' : ''}
        lowerIsBetter={lowerIsBetter}
      />
    </div>
  )
}

// Where the simulated completion sits next to real Deezer songs.
function BenchmarkScale({ benchmark, before, after }) {
  const place = (value) => `${Math.min(Math.max(value, 0), 100)}%`

  return (
    <div className="whatif-scale">
      <div
        className="whatif-scale-band"
        style={{
          left: place(benchmark.p10),
          width: `${benchmark.p90 - benchmark.p10}%`,
        }}
      />
      <div
        className="whatif-scale-median"
        style={{ left: place(benchmark.median) }}
        title={`Mediana Deezer: ${benchmark.median}%`}
      />
      <div
        className="whatif-scale-dot before"
        style={{ left: place(before) }}
        title={`Inițial: ${before}%`}
      />
      <div
        className="whatif-scale-dot after"
        style={{ left: place(after) }}
        title={`Modificat: ${after}%`}
      />
      <span className="whatif-scale-tick" style={{ left: '0%' }}>
        0%
      </span>
      <span className="whatif-scale-tick" style={{ left: '50%' }}>
        50%
      </span>
      <span className="whatif-scale-tick" style={{ left: '100%' }}>
        100%
      </span>
    </div>
  )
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
        if (id === requestId.current) setError(ERROR_TEXT)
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
        if (id === requestId.current) setError(ERROR_TEXT)
      })
      .finally(() => {
        if (id === requestId.current) setLoading(false)
      })
  }, [simId])

  if (!data) {
    return (
      <div className="whatif">
        <div className="whatif-eyebrow">Simulator de structură</div>
        <h4>Ce-ar fi dacă…</h4>
        <p className="whatif-subtitle">{error ?? 'Se încarcă...'}</p>
      </div>
    )
  }

  const { original, whatif, duration, energy = [] } = data
  const chorusLength = data.chorus_length ?? 0
  const chorusEnd = Math.min(chorusStart + chorusLength, duration)

  // Position on the timeline, aligned with the slider thumbs.
  const at = (seconds) =>
    `calc(${THUMB}px + (100% - ${2 * THUMB}px) * ${seconds / duration})`

  // Labels: the intro label grows to the left and the chorus label
  // to the right; near the edges or each other they move aside.
  const introSide = introEnd / duration < 0.1 ? 'right' : 'left'
  const chorusSide = chorusStart / duration > 0.88 ? 'left' : 'right'
  const labelsClash =
    !(introSide === 'left' && chorusSide === 'right') &&
    (chorusStart - introEnd) / duration < 0.14

  const ticks = []
  const step = duration > 240 ? 60 : 30

  for (let second = 0; second <= duration; second += step) {
    ticks.push(second)
  }

  function commit() {
    load(introEnd, chorusStart)
  }

  function reset() {
    load(original.intro_end, original.chorus_start)
  }

  const reasons = Object.keys(REASON_LABELS)
  const reasonMax = Math.max(
    1,
    ...reasons.map((reason) => original.reasons[reason] ?? 0),
    ...reasons.map((reason) => whatif.reasons[reason] ?? 0)
  )
  const [verdictClass, verdictText] = verdict(original, whatif)

  return (
    <div className="whatif">
      <div className="whatif-header">
        <div>
          <div className="whatif-eyebrow">Simulator de structură</div>
          <h4>Ce-ar fi dacă mutăm intro-ul și refrenul?</h4>
          <p className="whatif-subtitle">
            Trage marcajele pe piesă și vezi cum reacționează același
            public.
          </p>
        </div>

        <button
          className="whatif-reset"
          onClick={reset}
          disabled={loading}
        >
          ↺ Resetează
        </button>
      </div>

      <div className="whatif-timeline">
        <div className="whatif-track">
          <svg
            className="whatif-wave"
            viewBox={`0 0 ${energy.length || 1} 100`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {energy.map((value, index) => {
              const second = ((index + 0.5) / energy.length) * duration
              const height = 8 + value * 84
              let zone = 'verse'

              if (second < introEnd) zone = 'intro'
              else if (second >= chorusStart && second < chorusEnd) {
                zone = 'chorus'
              }

              return (
                <rect
                  key={index}
                  className={zone}
                  x={index + 0.15}
                  width={0.7}
                  y={50 - height / 2}
                  height={height}
                  rx={0.3}
                />
              )
            })}
          </svg>

          <div
            className="whatif-zone intro"
            style={{ left: at(0), width: `calc(${at(introEnd)} - ${THUMB}px)` }}
          />
          <div
            className="whatif-zone chorus"
            style={{
              left: at(chorusStart),
              width: `calc((100% - ${2 * THUMB}px) * ${
                (chorusEnd - chorusStart) / duration
              })`,
            }}
          />

          <div
            className="whatif-ghost"
            style={{ left: at(original.intro_end) }}
            title="Sfârșitul original al intro-ului"
          />
          <div
            className="whatif-ghost"
            style={{ left: at(original.chorus_start) }}
            title="Începutul original al refrenului"
          />

          <div
            className={`whatif-handle intro ${introSide}`}
            style={{ left: at(introEnd) }}
          >
            <span>INTRO · {formatTime(introEnd)}</span>
          </div>
          <div
            className={`whatif-handle chorus ${chorusSide} ${
              labelsClash ? 'raised' : ''
            }`}
            style={{ left: at(chorusStart) }}
          >
            <span>REFREN · {formatTime(chorusStart)}</span>
          </div>

          <input
            type="range"
            className="intro"
            aria-label="Sfârșitul intro-ului"
            min={0}
            max={duration}
            step={0.5}
            value={introEnd}
            disabled={loading}
            onChange={(event) =>
              setIntroEnd(Math.min(Number(event.target.value), chorusStart))
            }
            onPointerUp={commit}
            onKeyUp={commit}
          />
          <input
            type="range"
            className="chorus"
            aria-label="Începutul refrenului"
            min={0}
            max={duration}
            step={0.5}
            value={chorusStart}
            disabled={loading}
            onChange={(event) => {
              const value = Math.min(Number(event.target.value), duration - 1)
              setChorusStart(value)
              setIntroEnd((intro) => Math.min(intro, value))
            }}
            onPointerUp={commit}
            onKeyUp={commit}
          />
        </div>

        <div className="whatif-ticks">
          {ticks.map((second) => (
            <span key={second} style={{ left: at(second) }}>
              {formatTime(second)}
            </span>
          ))}
        </div>
      </div>

      <div className="whatif-legend">
        <span className="intro">
          <i /> Intro până la <strong>{formatTime(introEnd)}</strong>
          <em>inițial {formatTime(original.intro_end)}</em>
        </span>
        <span className="chorus">
          <i /> Refren de la <strong>{formatTime(chorusStart)}</strong>
          <em>inițial {formatTime(original.chorus_start)}</em>
        </span>
        <span className="ghost">
          <i /> Poziția inițială
        </span>
        <span className="duration">Durata piesei: {formatTime(duration)}</span>
      </div>

      {error && <p className="map-error">{error}</p>}

      <div className={`whatif-verdict ${verdictClass}`}>
        <span className="whatif-verdict-icon">
          {loading ? <span className="whatif-spinner" /> : VERDICT_ICONS[verdictClass]}
        </span>
        <span>
          {loading ? 'Se rulează din nou simularea pe același public...' : verdictText}
        </span>
      </div>

      <div className={`whatif-results ${loading ? 'loading' : ''}`}>
        <Metric
          main
          label="Ascultători care ajung la refren"
          before={original.reach_chorus}
          after={whatif.reach_chorus}
          unit="%"
        />
        <Metric
          label="Hit Score (media a 3 rulări)"
          before={original.hit_score}
          after={whatif.hit_score}
          unit=""
        />
        <Metric
          label="Rata de skip"
          before={original.skip_rate}
          after={whatif.skip_rate}
          unit="%"
          lowerIsBetter
        />
      </div>

      <div className={`whatif-lower ${loading ? 'loading' : ''}`}>
        <div className="whatif-card">
          <h5>De ce dau skip</h5>
          {reasons.map((reason) => {
            const before = original.reasons[reason] ?? 0
            const after = whatif.reasons[reason] ?? 0

            return (
              <div className="whatif-reason" key={reason}>
                <div className="whatif-reason-head">
                  <span>{REASON_LABELS[reason]}</span>
                  <span>
                    {before} → <strong>{after}</strong>{' '}
                    <Delta before={before} after={after} lowerIsBetter />
                  </span>
                </div>
                <div className="whatif-reason-bars">
                  <div
                    className="before"
                    style={{ width: `${(100 * before) / reasonMax}%` }}
                  />
                  <div
                    className="after"
                    style={{ width: `${(100 * after) / reasonMax}%` }}
                  />
                </div>
              </div>
            )
          })}
          <div className="whatif-reason-key">
            <span className="before">inițial</span>
            <span className="after">modificat</span>
          </div>
        </div>

        {whatif.completion_80 != null && (
          <div className="whatif-card benchmark">
            <h5>Comparație cu piese reale</h5>
            <p className="whatif-benchmark-value">
              Ascultă peste 80% din piesă:{' '}
              <strong>{whatif.completion_80}%</strong>{' '}
              <Delta
                before={original.completion_80}
                after={whatif.completion_80}
                unit=" pp"
              />
            </p>

            {data.benchmark && (
              <>
                <BenchmarkScale
                  benchmark={data.benchmark}
                  before={original.completion_80}
                  after={whatif.completion_80}
                />
                <p className="whatif-benchmark-ref">
                  Banda galbenă: majoritatea pieselor reale de pe Deezer (
                  {data.benchmark.p10}%–{data.benchmark.p90}%, mediana{' '}
                  {data.benchmark.median}%, {data.benchmark.songs} de piese).
                </p>
              </>
            )}
          </div>
        )}
      </div>

      <p className="whatif-note">
        Același public și aceleași rulări. Se mută doar marcajele de
        structură; sunetul piesei nu este modificat.
        {data.benchmark &&
          ` Reper: ${data.benchmark.source}, altă țară și alt an — doar orientativ, nu o validare.`}
      </p>
    </div>
  )
}
