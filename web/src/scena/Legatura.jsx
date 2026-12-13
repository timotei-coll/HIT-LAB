import { useEffect, useRef, useState } from 'react'
import { getPerson } from '../producer/api.js'
import { COUNTIES, GENRES } from '../producer/options.js'

const DID = ['n-a auzit-o', 'a dat skip', 'a ascultat-o până la capăt', 'a iubit-o']
const join = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} și ${list.at(-1)}` : list[0])

/** De ce a ajuns piesa de la unul la altul, dupa regulile simularii (backend/crowd/hub.py si sim/engine.py). */
function explain(link, from, to, giver) {
  const common = from.genres.filter((g) => g !== 'other' && to.genres.includes(g)).map((g) => (g === 'trap' ? 'trap' : GENRES[g].toLowerCase())), friends = from.friends.includes(to.id)
  const circle = friends ? `${to.name} e în cercul de prieteni al acestui ascultător (${from.friends.length} în total). Simularea alege la întâmplare dintre ei.` : 'Simularea l-a ales la întâmplare.'
  const taste = `${common.length ? `Au în comun: ${join(common)}` : 'Nu ascultă aceleași genuri'}${from.county === to.county ? `, iar amândoi sunt din ${COUNTIES[to.county]}` : ''}.`
  if (link.kind === 'sala' && link.step === 1) {
    return link.action === 'repost'
      ? [`${giver} a repostat clipul.`, common.length ? `Repostul ajunge la oameni cu același gust, din alte județe: amândoi ascultă ${join(common)}.` : 'Repostul ajunge la oameni cu gusturi apropiate.']
      : [`${giver} a trimis clipul prietenilor.`, friends ? `${to.name} e printre prietenii simulați pentru ${giver}.` : 'Simularea a ales un om la întâmplare.', taste]
  }
  if (link.kind === 'sala') return [`${giver} a iubit piesa și a trimis-o mai departe.`, circle, taste]
  return [`${giver} ${from.state === 3 ? 'a iubit piesa' : 'a ascultat piesa'} și a trimis-o mai departe${link.day ? `, în ziua ${link.day}` : ''}.`, circle, taste]
}

/** Cu mouse-ul pe un drum de pe harta: cine a trimis piesa, cui si de ce. */
export default function Legatura({ on, tara, simId, room }) {
  const card = useRef(null), known = useRef(new Map()), [found, setFound] = useState(null)

  useEffect(() => {
    if (!on) return
    let mouse = null, current = null, frame = 0, turn = 0
    const load = (i) => { if (!known.current.has(i)) known.current.set(i, getPerson(i, simId).catch((e) => { known.current.delete(i); throw e })); return known.current.get(i) }
    const look = async () => {
      frame = 0
      const link = mouse && tara.link(mouse.x, mouse.y)
      if (mouse && card.current) {
        const w = card.current.offsetWidth, h = card.current.offsetHeight
        card.current.style.transform = `translate(${Math.max(8, Math.min(innerWidth - w - 8, mouse.x + (mouse.x + w + 30 > innerWidth ? -w - 20 : 20)))}px, ${Math.max(8, Math.min(innerHeight - h - 8, mouse.y - h / 2))}px)`
      }
      if (link?.from === current?.from && link?.to === current?.to) return
      current = link
      const id = ++turn
      tara.trace(link)
      if (!link) return setFound(null)
      try { const [from, to] = await Promise.all([load(link.from), load(link.to)]); if (id === turn) setFound({ link, from, to }) } catch { if (id === turn) setFound(null) }
    }
    const move = (e) => { mouse = e.target.closest?.('button, .telefon, .cod') ? null : { x: e.clientX, y: e.clientY }; frame ||= requestAnimationFrame(look) }
    const out = () => { mouse = null; frame ||= requestAnimationFrame(look) }
    addEventListener('pointermove', move); document.documentElement.addEventListener('pointerleave', out)
    return () => { cancelAnimationFrame(frame); turn++; removeEventListener('pointermove', move); document.documentElement.removeEventListener('pointerleave', out); tara.trace(null); setFound(null) }
  }, [on, tara, simId])

  if (!on) return null
  const { link, from, to } = found ?? {}, giver = found && (room.find((p) => p.agent_id === link.from)?.nickname ?? from.name)
  return (
    <div ref={card} className="legatura" data-on={!!found || undefined} data-voi={link?.kind === 'sala' || undefined} role="status">
      {found && (
        <>
          <p className="drum"><b>{giver}</b><svg width="22" height="10" viewBox="0 0 22 10" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-label="către"><path d="M1 5h19M16 1l4 4-4 4" /></svg><b>{to.name}</b></p>
          <p className="unde-e">{to.age} de ani, {COUNTIES[to.county]}. Ascultător simulat</p>
          {explain(link, from, to, giver).filter(Boolean).map((line, i) => <p key={i}>{line}</p>)}
          <p className="apoi">{to.name.split(' ')[0]} {DID[link.state ?? to.state]}.</p>
          {link.more > 0 && <p className="unde-e">Pe același drum trec încă {link.more}.</p>}
        </>
      )}
    </div>
  )
}
