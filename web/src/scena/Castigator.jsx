import { useEffect, useState } from 'react'
import { postOf } from '../hittok/hittok.js'
import { watchCrowd } from '../live/live.js'
import { useScreen } from './ecranViu.js'

const number = new Intl.NumberFormat('ro-RO')
const POINTS = { share: 3, repost: 3, save: 1, like: 1, comment: 1, skip: -2, dislike: -3 } // la fel ca in backend/crowd/hub.py
const GOOD = ['like', 'comment', 'save', 'repost', 'share']
const NAMES = { dance: 'Dansul', story: 'Povestea', joke: 'Gluma' }
const WAYS = {
  puncte: { name: 'Combinat', unit: ['punct', 'puncte'], of: (c) => Object.entries(POINTS).reduce((s, [k, n]) => s + n * c[k], 0), note: 'Repost sau trimis: 3 puncte. Apreciere, comentariu sau salvare: 1. Skip: −2. „Nu mă interesează”: −3. Punctele sunt alese de noi.' },
  like: { name: 'Aprecieri', unit: ['apreciere', 'aprecieri'], of: (c) => c.like, note: 'Doar aprecierile primite de la sală.' },
  reactii: { name: 'Reacții', unit: ['reacție', 'reacții'], of: (c) => GOOD.reduce((s, k) => s + c[k], 0), note: 'Aprecieri, comentarii, salvări, reposturi și trimiteri, toate la fel.' },
}
const NONE = Object.fromEntries(Object.keys(POINTS).map((k) => [k, 0]))
const say = (n, [one, many]) => `${number.format(n)} ${Math.abs(n) === 1 ? one : (Math.abs(n) % 100 > 19 || (n && n % 100 === 0) ? 'de ' : '') + many}`

/** Ultima pagina: clipul care a placut cel mai mult salii, pe telefonul din mijloc, si clasamentul celor trei. */
export default function Castigator({ active, warm, shown, tara, piece }) {
  const [way, setWay] = useState('puncte'), [counts, setCounts] = useState(null)
  const { canvas, feed, clips, sound, mute, listen } = useScreen({ active, ready: active || warm, shown, tara, piece, look: 0, sparks: true, turn: false })
  const { of, unit, note } = WAYS[way]
  const list = clips.map((c) => { const n = counts?.[c.kind] ?? NONE; return { kind: c.kind, n, value: of(n), post: postOf(c) } })
    .sort((a, b) => b.value - a.value || WAYS.reactii.of(b.n) - WAYS.reactii.of(a.n) || b.n.repost + b.n.share - a.n.repost - a.n.share)
  const any = list.some((c) => Object.values(c.n).some(Boolean)), first = list[0], tie = any && list[1].value === first.value, best = Math.max(1, ...list.map((c) => Math.abs(c.value)))

  useEffect(() => {
    if (!active) return
    const live = watchCrowd((m) => { if (m.type === 'state' || m.type === 'action') setCounts(m.clips); if (m.type === 'reset') setCounts(null) })
    return () => live.close()
  }, [active])
  useEffect(() => { if (active) { feed.current.counts(counts); feed.current.pick(first.kind) } }, [active, counts, first.kind, feed])

  return (
    <div className="castigator" data-on={shown || undefined}>
      <canvas ref={canvas} className="telefon" role="img" aria-label={`Clipul câștigător: ${NAMES[first.kind]}`} />
      <header aria-live="polite">
        <h1>{any ? 'TikTok-ul câștigător' : 'Cine câștigă?'}</h1>
        {any ? (
          <div key={first.kind}>
            <p className="clipul">{NAMES[first.kind]}</p>
            <p>„{first.post.tag}”</p>
            <p className="total"><strong className="cifre">{say(first.value, unit)}</strong> de la sală</p>
            {tie && <p>La egalitate cu {NAMES[list[1].kind].toLowerCase()}. Au contat apoi reacțiile bune, pe urmă reposturile și trimiterile.</p>}
          </div>
        ) : <p>Sala n-a reacționat încă la niciun clip. Primul like schimbă pagina.</p>}
      </header>
      <section aria-label="Clasament">
        <div className="feluri" role="group" aria-label="Cum alegem câștigătorul">{Object.entries(WAYS).map(([k, w]) => <button type="button" key={k} aria-pressed={k === way} onClick={() => setWay(k)}>{w.name}</button>)}</div>
        <ol>
          {list.map((c, i) => (
            <li key={c.kind} data-prim={(any && i === 0) || undefined}>
              <span>{NAMES[c.kind]}</span><b className="cifre">{number.format(c.value)}</b>
              <i><i style={{ transform: `scaleX(${Math.max(0, c.value) / best})` }} /></i>
              <small>{say(c.n.like, ['apreciere', 'aprecieri'])}, {say(c.n.repost + c.n.share, ['distribuire', 'distribuiri'])}, {say(c.n.comment, ['comentariu', 'comentarii'])}</small>
            </li>
          ))}
        </ol>
        <p className="nota">{note}</p>
        <button type="button" className="sunetul" onClick={listen}>{mute ? 'Sunetul nu a pornit' : sound ? 'Oprește sunetul' : 'Pornește sunetul'}</button>
      </section>
    </div>
  )
}
