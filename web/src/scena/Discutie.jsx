import { useEffect, useRef, useState } from 'react'
import { askPerson } from '../producer/api.js'

// Discutia cu omul ales de pe harta. Raspunde serverul (chatul lui Doby): AI, sau dupa reguli daca AI-ul nu merge.
const ASK = [
  ['Ce muzică asculți de obicei?', 'Ce te-ar face să o asculți?', 'De la cine afli de piese noi?'],
  ['De ce ai dat skip?', 'Ce ai schimba la piesă?', 'Ce muzică îți place?'],
  ['Ce ți-a plăcut la ea?', 'De ce nu o iubești?', 'Ce ai schimba la piesă?'],
  ['De ce o iubești?', 'Ce părere ai de refren?', 'Cui ai trimite-o?'],
]
const LAST = 8 // cate replici vechi trimitem, ca sa tina minte despre ce vorbeam

export default function Discutie({ who, simId, memory, onBusy }) {
  const [lines, setLines] = useState(() => memory.get(who.id) ?? []), [text, setText] = useState(''), [busy, setBusy] = useState(false)
  const box = useRef(null), alive = useRef(true), first = who.name.split(' ')[0]

  useEffect(() => { alive.current = true; return () => { alive.current = false; onBusy(false) } }, [onBusy])
  useEffect(() => { box.current.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' }) }, [lines, busy])

  async function send(question) {
    const q = question.trim()
    if (!q || busy) return
    const before = lines.filter((l) => l.mode !== 'error'), keep = (next) => { memory.set(who.id, next); if (alive.current) setLines(next) }
    const asked = [...before, { role: 'user', text: q }]
    keep(asked); setText(''); setBusy(true); onBusy(true)
    let reply
    try {
      const { answer, mode } = await askPerson(who.id, simId, q, before.slice(-LAST).map(({ role, text: t }) => ({ role, text: t })))
      reply = { role: 'assistant', text: answer, mode, fresh: true }
    } catch { reply = { role: 'assistant', text: 'Nu a venit niciun răspuns. Mai întreabă o dată.', mode: 'error' } }
    keep([...asked, reply])
    if (alive.current) { setBusy(false); onBusy(false) }
  }

  return (
    <div className="discutie">
      <h3>Vorbește cu {first} <span className="semn-ai">Personaj virtual, răspunsuri AI</span></h3>
      <div className="replici" ref={box} role="log" aria-live="polite">
        {!lines.length && <p data-role="assistant">Salut, sunt {first}. {who.state ? 'Întreabă-mă ce cred despre piesă.' : 'Piesa ta n-a ajuns la mine. Întreabă-mă de ce.'}</p>}
        {lines.map((l, i) => (
          <p key={i} data-role={l.role} data-mode={l.mode}>
            {l.fresh && i === lines.length - 1 ? l.text.split(' ').map((w, k) => <span key={k} style={{ animationDelay: `${k * 28}ms` }}>{w} </span>) : l.text}
            {l.mode === 'fallback' && <small>răspuns după reguli, fără AI</small>}
          </p>
        ))}
        {busy && <p data-role="assistant" className="scrie" aria-label={`${first} scrie`}><i /><i /><i /></p>}
      </div>
      <div className="intrebari" data-mari={!lines.length || undefined}>{ASK[who.state].map((q) => <button type="button" key={q} disabled={busy} onClick={() => send(q)}>{q}</button>)}</div>
      <form onSubmit={(e) => { e.preventDefault(); send(text) }}>
        <input type="text" value={text} maxLength={500} placeholder="Scrie o întrebare" aria-label={`O întrebare pentru ${who.name}`} autoComplete="off" onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="plin" disabled={busy || !text.trim()}>Întreabă</button>
      </form>
    </div>
  )
}
