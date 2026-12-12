# HitTok: clipurile virtuale

Trei clipuri de 15 secunde (dansul, povestea, gluma), diferite pentru fiecare piesă, desenate din cod pe refren, într-un ecran de telefon cu swipe, like, comentarii, salvare, repost și trimitere.

**De încercat:** pornești serverul și site-ul, apoi deschizi `http://localhost:5173/hittok-test.html` și alegi un mp3.

## În React

```jsx
import HitTok from './hittok/HitTok'

<div style={{ height: '90dvh' }}>
  <HitTok title="Cenușă" artist="Roxen" analysis={analysis} audioUrl={audioUrl} me={nickname} onAction={handle} />
</div>
```

- `analysis`: răspunsul de la `POST /api/analyze`. De acolo vin refrenul, bătăile și starea.
- `audioUrl`: piesa întreagă, de exemplu `URL.createObjectURL(file)`. Clipul pornește singur cu 3 secunde înainte de refren.
- `me`: nickname-ul cu care apar comentariile omului.
- `posts` (opțional): `{ dance: { user, age, city, tag, likes, saves, shares, comments: [[cine, text]] }, story: {...}, joke: {...} }`. Pune-l într-o constantă sau în `useMemo`, altfel telefonul se reface la fiecare randare.

## Ce primești în `onAction`

`{ action, clip, user, points, to?, text?, second? }`

| action | puncte |
|---|---|
| `share`, `repost` | +3 |
| `like`, `save`, `comment` | +1 |
| `skip` (swipe înainte de refren) | −2 |
| `dislike` (Nu mă interesează) | −3 |
| `unlike`, `unsave`, `unshare`, `unrepost` | scad punctele înapoi |
| `follow`, `unfollow` | 0 |

Suma punctelor dă săgeata de lângă scor: `rotate(${-65 * Math.tanh(points / 6)}deg)`. Punctele sunt alegerea noastră, nu date reale, și nu schimbă Hit Score-ul din simulare.

## De ce diferă clipurile

Sunt 9 scene desenate: cameră, terasă, autobuz, mașină, tractor, plajă, concert, trotinete, clasă. Gemini le alege după piesă și scrie textele, postarea și comentariile (`analysis.clips`). Dacă `analysis.clips` e `null`, scena și textele se aleg din cele pregătite în `clipuri.js`, după starea, genul și sunetul piesei. `analysis.trend` e numele trendului, pentru verdict.

Scenă nouă: o funcție în `scene.js`, adăugată în `TEXT`, `SLOTS` și `drawClip` din `clipuri.js` și în `SCENES` din `backend/audio/gemini.py`.

## Bine de știut

- Numele, comentariile și cifrele de like din `hittok.js` sunt **inventate, de exemplu**. Înlocuiește-le prin `posts` cu cele din simulare.
- Taburile de sus, căutarea și bara de jos sunt doar decor.
- Comentariile scrise de oameni rămân doar în pagina lor. Dacă le arătați pe ecranul mare, filtrați-le întâi.
- Pe un telefon adevărat, HitTok ocupă tot ecranul, fără rama de iPhone.
- Codul a fost scris cu ajutorul Claude Code.
