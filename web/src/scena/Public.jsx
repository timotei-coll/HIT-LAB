import { useEffect, useRef, useState } from 'react'
import { COUNTIES, GENRES, PLATFORMS } from '../producer/options.js'
import { AGES, toTarget } from './public.js'

const plain = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
const SORTED = Object.entries(COUNTIES).sort((a, b) => a[1].localeCompare(b[1], 'ro'))
const number = new Intl.NumberFormat('ro-RO')

function Row({ options, chosen, onChange, label }) {
  return (
    <div className="rand" role="group" aria-label={label}>
      {Object.entries(options).map(([code, name]) => (
        <button type="button" key={code} aria-pressed={chosen.includes(code)} onClick={() => onChange(chosen.includes(code) ? chosen.filter((c) => c !== code) : [...chosen, code])}>{name}</button>
      ))}
    </div>
  )
}

export default function Public({ active, tara, choice, onChange, onRun, run }) {
  const [text, setText] = useState(''), [found, setFound] = useState(null), [offline, setOffline] = useState(false)
  const set = (change) => onChange({ ...choice, ...change })
  const { ages, counties, genres, platforms, promotion } = choice, some = Array.isArray(counties) ? counties : []
  const target = toTarget(choice), key = JSON.stringify([ages, counties, genres, platforms])
  const shown = SORTED.filter(([, name]) => plain(name).includes(plain(text)))
  const shownCount = useRef(null), last = useRef(0)

  useEffect(() => { // harta arata exact oamenii alesi: serverul foloseste aceeasi regula ca simularea
    if (!active) return
    const c = new AbortController(), pick = JSON.parse(key)
    const [a, where, g, p] = pick, any = a || where?.length || g.length || p.length
    tara.view(Array.isArray(where) && where.length ? { counties: where } : { cam: { z: 0.3, far: 10.8 } }, 1.9)
    const wait = setTimeout(async () => {
      if (!any) { tara.states(null); setFound(null); setOffline(false); return }
      const body = toTarget({ ages: a ?? 'all', counties: where?.length ? where : 'all', genres: g, platforms: p })
      try {
        const answer = await fetch('/api/audience', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: c.signal })
        if (!answer.ok) throw new Error()
        const { count, members } = await answer.json(), bytes = atob(members)
        tara.states(Array.from(bytes, (b) => (b.charCodeAt(0) ? -1 : -2)))
        setFound(count); setOffline(false)
      } catch (e) { if (e.name !== 'AbortError') { setFound(null); setOffline(true) } }
    }, 120)
    return () => { clearTimeout(wait); c.abort() }
  }, [key, active, tara])
  useEffect(() => { if (active) return () => { tara.states(null) } }, [active, tara])

  useEffect(() => { // numarul urca sau coboara pana la valoarea noua
    if (found == null || !shownCount.current) return
    const from = last.current, t0 = performance.now()
    let frame
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 600), v = Math.round(from + (found - from) * (1 - (1 - k) ** 3))
      last.current = v; shownCount.current.textContent = number.format(v)
      if (k < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [found])

  function age(i) { // varste vecine: un click in afara intinde alegerea, unul pe margine o scurteaza
    if (!Array.isArray(ages)) return set({ ages: [i, i] })
    const [a, b] = ages
    if (a === b && a === i) return set({ ages: null })
    if (i < a) return set({ ages: [i, b] })
    if (i > b) return set({ ages: [a, i] })
    set({ ages: i === a ? [a + 1, b] : i === b ? [a, b - 1] : [i, i] })
  }
  const county = (code) => { const next = some.includes(code) ? some.filter((c) => c !== code) : [...some, code]; set({ counties: next.length ? next : null }) }

  const missing = !counties && !ages ? 'Alege vârsta și județul' : !ages ? 'Alege vârsta' : !counties ? 'Alege județul' : found === 0 ? 'Nimeni nu se potrivește, scoate un filtru' : null
  return (
    <div className="public">
      <div className="alegeri" inert={run.busy}>
        <h1>Cui îi trimiți piesa prima dată?</h1>
        <div className="rand varste" role="group" aria-label="Vârsta">
          {AGES.map(([a, b], i) => <button type="button" key={a} aria-pressed={Array.isArray(ages) && i >= ages[0] && i <= ages[1]} onClick={() => age(i)}>{a}–{b}</button>)}
          <button type="button" aria-pressed={ages === 'all'} onClick={() => set({ ages: ages === 'all' ? null : 'all' })}>Orice vârstă</button>
        </div>

        <div className="cauta">
          <input type="text" value={text} placeholder="Caută un județ" aria-label="Caută un județ" autoComplete="off" onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && text.trim() && shown.length) { county(shown[0][0]); setText('') } if (e.key === 'Escape') { setText(''); e.currentTarget.blur() } }} />
          <button type="button" aria-pressed={counties === 'all'} onClick={() => set({ counties: counties === 'all' ? null : 'all' })}>Toată România</button>
        </div>
        <div className="judete" role="group" aria-label="Județe">
          {shown.map(([code, name]) => <button type="button" key={code} aria-pressed={some.includes(code)} onClick={() => county(code)}>{name}</button>)}
          {!shown.length && <p>Niciun județ nu se numește așa.</p>}
        </div>

        <details onToggle={(e) => { if (e.currentTarget.open) e.currentTarget.scrollIntoView({ block: 'end', behavior: 'smooth' }) }}>
          <summary>Mai multe opțiuni{genres.length + platforms.length > 0 && `, filtre alese: ${genres.length + platforms.length}`}</summary>
          <Row label="Ce muzică ascultă" options={GENRES} chosen={genres} onChange={(v) => set({ genres: v })} />
          <Row label="Unde ascultă" options={PLATFORMS} chosen={platforms} onChange={(v) => set({ platforms: v })} />
        </details>
      </div>

      <div className="rand promo" role="group" aria-label="Cât o promovezi" inert={run.busy}>
        <span>Cât o promovezi?</span>
        {[[1, 'Puțin'], [2, 'De 2 ori mai mult'], [3, 'De 3 ori mai mult']].map(([v, name]) => <button type="button" key={v} aria-pressed={promotion === v} onClick={() => set({ promotion: v })}>{name}</button>)}
      </div>

      <div className="porneste">
        <button type="button" className="plin" disabled={!target || !found || run.busy} onClick={onRun}>{run.busy ? 'Simulăm 30 de zile…' : 'Simulează'}</button>
        <p role="status">{run.error ?? (run.done && !run.done.heard ? 'Nu a auzit-o nimeni. Alege mai mulți oameni sau promoveaz-o mai mult.' : missing)}</p>
      </div>

      <p className="cati" data-on={found != null || undefined}>
        <strong className="cifre" ref={shownCount}>0</strong>
        {found === 1 ? 'ascultător simulat' : `${found && (found % 100 === 0 || found % 100 > 19) ? 'de ' : ''}ascultători simulați`}
      </p>
      {offline && <p className="greseala" role="alert">Serverul nu răspunde. Verifică dacă e pornit, apoi alege din nou.</p>}
    </div>
  )
}
