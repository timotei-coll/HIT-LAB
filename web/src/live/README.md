# Legătura live: telefoanele din sală și ecranul mare

Telefonul trimite acțiunea la server, serverul o anunță tuturor, iar ecranul mare desenează linia. Totul stă doar în memorie: la repornirea serverului sau la „Golește sala” dispare.

## Cum se încearcă

1. Pune cele 8 fragmente în `web/public/audio/` (numele sunt în `web/src/jury/config.js`). Nu ajung pe GitHub.
2. `npm run build` în `web/`, apoi pornește backend-ul. Site-ul, telefoanele și serverul au aceeași adresă, de exemplu `http://localhost:8000`.
3. Telefonul: `/jurat.html`. Cu `/jurat.html?proba`, fiecare tab e alt om.

Codul QR folosește variabila `PUBLIC_URL`, adică adresa tunelului. Fără ea, merge doar în aceeași rețea Wi-Fi, cu serverul pornit pe `0.0.0.0`.

## Pe telefon (Matei: `web/jurat.html`, `web/src/jury/`)

Chestionar, 3 fragmente, HitTok cu piesa de pe scenă, mulțumire. `joinCrowd({ nickname, profile, onShow, onReach, onReset })` intră în sală, iar serverul alege botul care seamănă cel mai mult: același județ, aceeași vârstă, cele mai multe genuri în comun. La refresh sau când pică netul, omul rămâne același punct.

## Pe ecranul mare (`Room.jsx`, `CrowdLines.jsx`)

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
