import { useEffect, useRef, useState } from 'react'
import { clock, describeTarget, EVERYONE, GENRES, PLATFORMS } from './options.js'
import { Wave } from './SongView.jsx'

const number = new Intl.NumberFormat('ro-RO', { useGrouping: 'always' })
const percent = (rate) => `${Math.round(rate * 100)}%`
const MIN_HEARD = 50 // sub atât, procentul unui grup nu spune nimic
const ageLabel = (key) => `${key.replace('-', '–')} ani`

const REASONS = {
  intro_too_long: 'Durează prea mult până la refren',
  low_energy: 'Prea puțină energie',
  not_my_genre: 'Nu e genul lor',
  too_repetitive: 'Se repetă prea mult',
}

function advice(reason, song) {
  switch (reason) {
    case 'intro_too_long':
      return song.chorus
        ? `Primul refren vine la ${clock(song.chorus.start)}. Încearcă o variantă în care intră mai repede.`
        : 'Încearcă o variantă cu intro mai scurt.'
    case 'low_energy': return 'Încearcă o variantă mai plină în părțile liniștite.'
    case 'not_my_genre': return song.genre
      ? `Cel mai des e vorba de gust, nu de piesă. Încearcă un public care ascultă ${GENRES[song.genre].toLowerCase()}.`
      : 'Cel mai des e vorba de gust, nu de piesă. Încearcă un public cu alte gusturi.'
    case 'too_repetitive': return 'Încearcă o variantă mai scurtă sau cu o schimbare în a doua parte.'
    default: return null
  }
}

function Bars({ title, rows, format }) {
  if (!rows.length) return null
  const top = Math.max(...rows.map((r) => r.value))
  return (
    <div className="bars">
      <h3>{title}</h3>
      <ul>
        {rows.map((r) => (
          <li key={r.label}>
            <span>{r.label}</span>
            <span className="num">{format(r.value)}</span>
            <i style={{ width: `${(r.value / top) * 100}%` }} aria-hidden="true" />
          </li>
        ))}
      </ul>
    </div>
  )
}

function Retention({ song, curve }) {
  const [at, setAt] = useState(null)
  const last = curve.length - 1
  const x = (s) => (s / last) * 100
  const path = curve.map((v, s) => `${s ? 'L' : 'M'}${x(s)} ${(1 - v) * 100}`).join('')

  function point(event) {
    const box = event.currentTarget.getBoundingClientRect()
    const share = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width))
    setAt(Math.round(share * last))
  }

  const moments = [
    ['La primele versuri', song.intro_end],
    ['La primul refren', song.chorus?.start],
    ['La final', last],
  ].filter(([, s]) => s != null && s <= last).map(([label, s]) => [label, Math.floor(s)])

  return (
    <div className="retention">
      <h3>Câți mai ascultă</h3>
      <p className="quiet" aria-hidden="true">
        {at == null ? 'Plimbă-te pe grafic ca să vezi fiecare secundă.' : `La ${clock(at)} mai ascultă ${percent(curve[at])} dintre cei care au pornit piesa.`}
      </p>
      <div className="aligned" onPointerMove={point} onPointerDown={point} onPointerLeave={() => setAt(null)}>
        <Wave song={song} />
        <div className="plot">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path className="area" d={`${path}L100 100L0 100Z`} />
            <path className="line" d={path} />
          </svg>
          <span className="y top">100%</span>
          <span className="y bottom">0%</span>
        </div>
        {at != null && <i className="cursor" style={{ left: `${x(at)}%` }} aria-hidden="true" />}
      </div>
      <dl className="facts">
        {moments.map(([label, s]) => (
          <div key={label}><dt>{label} ({clock(s)})</dt><dd>{percent(curve[s])}</dd></div>
        ))}
      </dl>
    </div>
  )
}

export default function Results({ song, sim, target }) {
  const { summary } = sim
  const { heard, skipped, loved, hit_score: score, hit_score_range: range, surprise, breakdown } = summary
  const box = useRef(null)
  // Acolade: în Chrome nou scrollIntoView întoarce o promisiune, iar React ar lua-o drept funcție de curățare.
  useEffect(() => { box.current.scrollIntoView({ block: 'start' }) }, [sim])

  const enough = heard >= MIN_HEARD
  const everyone = describeTarget(target) === describeTarget(EVERYONE)
  const groups = (list, label) => list
    .filter((g) => g.heard >= MIN_HEARD && g.love_rate != null)
    .map((g) => ({ label: label(g.key), value: g.love_rate }))
    .sort((a, b) => b.value - a.value)
  const reasons = Object.entries(summary.reasons ?? {}).map(([code, value]) => ({ code, label: REASONS[code] ?? code, value }))

  return (
    <section className="result" ref={box} aria-labelledby="result-title">
      <div className="headline">
        <div>
          {enough ? (
            <>
              <h2 id="result-title">Hit Score</h2>
              <p className="score"><strong>{score}</strong> din 100</p>
              {range && <p className="quiet">{range[0] === range[1] ? `${range[0]} în toate cele trei rulări` : `Între ${range[0]} și ${range[1]}, din trei rulări`}</p>}
            </>
          ) : (
            <>
              <h2 id="result-title">Prea puțini ascultători pentru un scor</h2>
              <p>Alege un public mai larg și simulează din nou.</p>
            </>
          )}
        </div>
        <a className="button primary" href="#harta">Deschide harta</a>
      </div>

      <p className="reach">
        Piesa a ajuns la {number.format(heard)} din {number.format(sim.n_agents)} de ascultători virtuali.
        {enough && ` ${number.format(skipped)} au dat skip, iar ${number.format(loved)} o iubesc.`}
      </p>
      <p className="quiet">Am pornit de la: {describeTarget(target)}.</p>
      {sim.mock && <p className="note">Date de probă: simularea nu e încă versiunea finală.</p>}

      {enough && (
        <>
          <Retention song={song} curve={summary.skip_curve} />

          {reasons.length > 0 && (
            <div className="why">
              <Bars title="De ce dau skip" rows={reasons} format={(n) => number.format(n)} />
              {advice(reasons[0].code, song) && (
                <div className="try"><h3>De încercat</h3><p>{advice(reasons[0].code, song)}</p></div>
              )}
            </div>
          )}

          <h2 className="who">Cine o iubește</h2>
          <p className="quiet">Din 100 de oameni care au auzit piesa, câți o iubesc. Grupurile cu sub {MIN_HEARD} de ascultători lipsesc.</p>
          <div className="groups">
            <Bars title="După vârstă" rows={groups(breakdown.age, ageLabel)} format={percent} />
            <Bars title="După ce ascultă" rows={groups(breakdown.genre, (k) => GENRES[k])} format={percent} />
            <Bars title="După platformă" rows={groups(breakdown.platform, (k) => PLATFORMS[k])} format={percent} />
          </div>

          <div className="surprise">
            <h3>Publicul surpriză</h3>
            {surprise ? (
              <p><strong>{ageLabel(surprise.label)}, din afara publicului ales.</strong> Din {number.format(surprise.heard)} care au auzit piesa, {percent(surprise.love_rate)} o iubesc.</p>
            ) : (
              <p>{everyone
                ? 'Ai pornit de la toată lumea, deci nimeni nu e surpriză. Alege un public și simulează din nou.'
                : 'Piesa n-a ajuns la destui oameni din afara publicului ales.'}</p>
            )}
          </div>
        </>
      )}
    </section>
  )
}
