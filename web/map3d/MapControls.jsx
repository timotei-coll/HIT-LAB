
import {
  STATE_COLORS,
  STATE_LABELS,
} from './mapUtils.js'

export default function MapControls({
  day,
  setDay,
  playing,
  setPlaying,
  counts,
  maxDay = 30,
}) {
  return (
    <div className="map-controls">

      <div className="map-timeline">

        <button onClick={() => {
          if (!playing && day >= maxDay) {
            setDay(0)
          }

          setPlaying(!playing)
        }}>
          {playing ? 'Pause' : 'Play'}
        </button>

        <button onClick={() => {
          setPlaying(false)
          setDay(0)
        }}>
          Reset
        </button>

        <input
          type="range"
          min={0}
          max={maxDay}
          step={1}
          value={day}
          onChange={event => {
            setPlaying(false)
            setDay(Number(event.target.value))
          }}
        />

        <strong>
          Day {day} / {maxDay}
        </strong>

      </div>

      <div className="map-legend">

        {STATE_LABELS.map((label, index) => (
          <div
            className="map-legend-item"
            key={label}
          >
            <span
              className="map-legend-dot"
              style={{
                backgroundColor: STATE_COLORS[index],
              }}
            />

            <span>{label}</span>

            <strong>
              {(counts[index] ?? 0)
                .toLocaleString('en-US')}
            </strong>
          </div>
        ))}

      </div>

    </div>
  )
}
