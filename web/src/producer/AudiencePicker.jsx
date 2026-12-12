import { useState } from 'react'
import { AGE_FROM, AGE_TO, COUNTIES, describeTarget, GENRES, PLATFORMS } from './options.js'

const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const BIG = ['B', 'CJ', 'IS', 'TM', 'CT', 'BV']

function Toggles({ legend, options, chosen, onChange }) {
  const flip = (code) => onChange(chosen.includes(code) ? chosen.filter((c) => c !== code) : [...chosen, code])
  return (
    <fieldset>
      <legend>{legend}</legend>
      <div className="toggles">
        {Object.entries(options).map(([code, label]) => (
          <button type="button" key={code} aria-pressed={chosen.includes(code)} onClick={() => flip(code)}>{label}</button>
        ))}
      </div>
    </fieldset>
  )
}

function Counties({ chosen, onChange }) {
  const [text, setText] = useState('')
  const [unknown, setUnknown] = useState(false)
  const shown = [...BIG, ...chosen.filter((c) => !BIG.includes(c))]

  function add(value) {
    const wanted = plain(value)
    const match = Object.entries(COUNTIES).find(([, name]) => plain(name) === wanted)
    if (!match) return false
    if (!chosen.includes(match[0])) onChange([...chosen, match[0]])
    setText('')
    setUnknown(false)
    return true
  }

  return (
    <div>
      <Toggles legend="Județe" chosen={chosen} onChange={onChange}
        options={Object.fromEntries(shown.map((c) => [c, COUNTIES[c]]))} />
      <form className="county" onSubmit={(e) => { e.preventDefault(); if (text.trim() && !add(text)) setUnknown(true) }}>
        <label htmlFor="county">Alt județ</label>
        <input id="county" list="counties" value={text} placeholder="Suceava" autoComplete="off"
          aria-invalid={unknown} aria-describedby={unknown ? 'county-error' : undefined}
          onChange={(e) => { setText(e.target.value); setUnknown(false) }} />
        <datalist id="counties">{Object.values(COUNTIES).map((name) => <option key={name} value={name} />)}</datalist>
        <button type="submit">Adaugă</button>
      </form>
      {unknown && <p className="error" id="county-error" role="alert">Nu găsim județul „{text}”. Alege unul din listă.</p>}
    </div>
  )
}

export default function AudiencePicker({ target, onChange }) {
  const set = (changes) => onChange({ ...target, ...changes })

  return (
    <section className="audience" aria-labelledby="audience-title">
      <h2 id="audience-title">Cui îi trimiți piesa prima dată?</h2>
      <p className="quiet">De la ei pornește în ziua 1. Apoi poate ajunge la oricine, prin prieteni.</p>

      <fieldset>
        <legend>Vârstă</legend>
        <div className="ages">
          <label>de la{' '}
            <select value={target.age_min}
              onChange={(e) => { const v = +e.target.value; set({ age_min: v, age_max: Math.max(target.age_max, AGE_TO[AGE_FROM.indexOf(v)]) }) }}>
              {AGE_FROM.map((age) => <option key={age} value={age}>{age} ani</option>)}
            </select>
          </label>
          <label>până la{' '}
            <select value={target.age_max}
              onChange={(e) => { const v = +e.target.value; set({ age_max: v, age_min: Math.min(target.age_min, AGE_FROM[AGE_TO.indexOf(v)]) }) }}>
              {AGE_TO.map((age) => <option key={age} value={age}>{age === 120 ? 'orice vârstă' : `${age} ani`}</option>)}
            </select>
          </label>
        </div>
      </fieldset>
      <Counties chosen={target.counties} onChange={(counties) => set({ counties })} />
      <Toggles legend="Ce muzică ascultă" options={GENRES} chosen={target.genres} onChange={(genres) => set({ genres })} />
      <Toggles legend="Unde ascultă" options={PLATFORMS} chosen={target.platforms} onChange={(platforms) => set({ platforms })} />

      <p className="chosen" aria-live="polite">Pornim de la: <strong>{describeTarget(target)}</strong></p>
    </section>
  )
}
