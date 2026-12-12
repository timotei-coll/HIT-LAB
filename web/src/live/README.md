# Legătura live: telefoanele din sală și ecranul mare

Telefonul trimite acțiunea la server, serverul o anunță tuturor, iar ecranul mare desenează linia. Totul stă doar în memorie: la repornirea serverului sau la „Golește sala” dispare.

**De încercat:** `http://localhost:5173/live-test.html`. „Deschide un telefon” arată ce vede un jurat.

## Pe telefon, după chestionar (Matei)

```jsx
import { joinCrowd, loadShow } from './live/live'

const live = await joinCrowd({
  nickname, agentId,                 // agentId: botul din chestionar, 0-9999, sau null
  onShow: async () => setShow(await loadShow()),   // prezentatorul a ales piesa
  onReach: (n) => setMessage(`Ai dus piesa la ${n} oameni virtuali`),
  onReset: () => location.reload(),
})

{show && <HitTok {...show} me={live.nickname} message={message} onAction={live.onAction} />}
```

- Dacă porecla nu e bună, `joinCrowd` aruncă o eroare cu text în română, de afișat sub câmp.
- Dacă botul e deja luat de altcineva, serverul dă unul apropiat. Folosiți `live.agentId`, nu pe cel cerut.
- La refresh sau când pică netul, omul rămâne același punct.

## Pe ecranul mare (Timotei, Doby)

```js
import { startShow, watchCrowd, resetCrowd } from './live/live'
import { makeLines } from './live/lines'

const lines = makeLines((agentId) => [x, y])         // poziția botului pe ecran
watchCrowd((m) => {
  if (m.type === 'state') lines.people(m.people)
  if (m.type === 'join') lines.person(m.person)
  if (m.type === 'action') lines.crowd(m)            // linii aurii
})
lines.bot(from, to)                                  // linii subțiri, din sim.shares
lines.draw(ctx, performance.now())                   // la fiecare cadru

await startShow({ songId, simId, title, artist, start: makeClips(analysis)[0].start })
```

`startShow` și `resetCrowd` merg doar de pe laptopul cu serverul, la `localhost`. Telefoanele primesc doar cele 15 secunde ale clipului, nu piesa întreagă.

## Cum se răspândește

- „Trimite” ajunge la 3 prieteni ai botului, din simulare.
- „Repostează” ajunge la 12 boți cu care are cel puțin un gen preferat în comun, fiecare din alt județ.
- Reacția fiecărui bot e cea din simulare. Dacă acolo n-a auzit piesa, se trage la sorți cu procentele celorlalți.
- Doar cei care iubesc piesa o trimit mai departe, la câte 2 prieteni, de cel mult 4 ori la rând.
- `trend` e între -1 și 1 și ține cont de câți oameni participă. Nu schimbă Hit Score-ul.
- Comentariile doar se numără. Textul lor nu pleacă de pe telefon.
