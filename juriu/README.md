# HIT-LAB · Juriul live (QR + HitTok)

Demo-ul live pentru juriu, din `API.md` („chestionarul QR”).

1. Pe ecranul mare apare un cod QR. Juratul îl scanează și completează: **poreclă** (fără nume real), **grupa de vârstă**, **județul**, **ce muzică ascultă** și acordul.
2. Ascultă **3 fragmente** de 10 secunde, alese de server din cele 8 piese: niciodată aceeași piesă de două ori, cât mai variat ca gen, echilibrat între jurați. La fiecare răspunde: „Ce gen muzical crezi că este?” și „Cum ți se pare melodia?” (Skip / Merge / O iubesc).
3. Ajunge în **HitTok** (componenta lui Timotei) cu piesa prezentată pe scenă: 3 clipuri (dans, poveste, glumă).
4. Fiecare reacție a lui se vede live pe harta de pe ecran: unde ajunge TikTok-ul, pe populația virtuală HIT-LAB de 10.000 de oameni.
5. Lângă **Hit Score**-ul piesei, o săgeată arată efectul juriului prin HitTok.
6. După ce trece cu swipe de toate cele 3 clipuri: „Mulțumim pentru atenție! Noi am fost echipa HIT-LAB.”

## Pornire

Ai nevoie de Node.js 18+. Nu are dependențe.

```
cd juriu
node server.js
```

- Ecranul mare: http://localhost:3000/ (pe localhost butoanele de admin merg fără cheie).
- Telefoanele: link-ul din QR. Fără `PUBLIC_URL`, merge doar în aceeași rețea Wi-Fi.
- **Pentru oricine, de pe orice rețea:** `powershell -ExecutionPolicy Bypass -File .\porneste-public.ps1`. Pornește un tunel Cloudflare (gratuit, fără cont; `winget install Cloudflare.cloudflared`), pune adresa publică în QR, generează o cheie de admin și deschide ecranul. Adresa se schimbă la fiecare pornire și merge cât timp laptopul rulează scriptul. Pentru o adresă fixă, modulul trebuie pus pe un hosting.

Variabile de mediu: `PORT` (implicit 3000), `PUBLIC_URL` (adresa publică), `ADMIN_KEY` (cheia pentru butoanele de admin când ecranul e deschis de pe alt calculator: `/?key=CHEIA`).

**Fragmentele audio nu sunt în git** (piese cu drepturi de autor, repo public). Pune cele 8 mp3-uri în `public/audio/`, cu numele din `public/config.js`.

## Pe scenă

Pe ecranul mare alegi piesa și apeși **„▶ Prezintă piesa în HitTok”**. Toți jurații care au terminat fragmentele văd imediat cele 3 clipuri ale piesei. Când schimbi piesa, telefoanele se schimbă singure. „Șterge reacțiile la piesa asta” golește harta pentru piesa prezentată.

## Unde ajunge TikTok-ul (distribuire.js)

Populația și prietenii vin din `date/populatie.json`, exportat cu `tools/export_populatie.py` din codul lui Doby (`backend/sim/population.py` + `network.py`, de pe `main`, seed 42), fără să-l modifice:

- județul, vârsta și poziția: populația oficială pe județe;
- cine are cont de TikTok: `platform_usage.csv` (sondaj, pe vârste);
- ce genuri ascultă: `genre_by_age.csv` (sondaj, pe vârste);
- prietenii: rețeaua lui Doby (în medie 25). Parametrii rețelei sunt ipoteze ale echipei (`SOURCES_network_v2.md`), nu valori măsurate.

Fiecare jurat e legat de omul virtual care îi seamănă cel mai mult: același județ, aceeași vârstă, cele mai multe genuri în comun. Prin el primește prieteni.

Nu există date măsurate despre câți oameni atinge fiecare tip de reacție, deci nu am inventat numere. Fiecare reacție trece prin filtre din datele de mai sus:

| Reacție | Ajunge la | În medie* |
|---|---|---|
| repost | prietenii cu TikTok + prietenii lor cu TikTok care ascultă genul piesei | ~39 |
| trimite (share) | prietenii cu TikTok | ~11 |
| comentariu | prietenii cu TikTok care ascultă genul piesei | ~3 |
| like | prietenii cu TikTok care ascultă genul piesei, din același județ | ~1–2 |
| swipe, „Nu mă interesează”, save, follow | nimeni | 0 |

\* măsurat pe 200 de jurați de test. Fiecare grup e inclus în cel de deasupra, deci ordinea e garantată.

Reactualizare după ce se schimbă datele lui Doby/Matei: `python tools/export_populatie.py ../backend date/populatie.json` (numpy, pandas, shapely).

## Scorul și săgeata

- **Hit Score**: din simulatorul HIT-LAB. Doar La Galop are analiză în `data/examples`: 35 (33–35 pe 3 seed-uri, public: toți). Celelalte piese au `hitScore: null` până le analizează `/api/analyze`; se completează în `public/config.js`.
- **Săgeata**: formula lui Timotei din HitTok, `rotate(-65 * tanh(puncte / 6))`, pe **media** punctelor pe jurat (cu suma s-ar bloca sus de la câțiva jurați). Punctele (repost/share +3, like/save/comment +1, swipe −2, „Nu mă interesează” −3) se recalculează pe server. Săgeata nu schimbă Hit Score-ul.

## HitTok

`public/hittok/` e copia fișierelor din `web/src/hittok/` (main, commit d44371f), ca să meargă fără Vite. Singura modificare: opțiunea `onSwipe` în `mountHitTok` (un apel în `go()`), ca juriul să știe când juratul a trecut de toate clipurile. Fără ea, componenta se comportă identic.

## API

| Adresă | Ce face |
|---|---|
| `GET /api/info` | link-ul din QR |
| `GET /api/jurors` | jurații, piesa prezentată, distribuirea ei |
| `GET /api/events` | evenimente live (SSE): `juror`, `present`, `spread`, `stats`, `reset` |
| `GET /api/population` | pozițiile celor 10.000 de oameni virtuali |
| `GET /api/spread?trackId=` | unde a ajuns TikTok-ul (muchii `[de_la, la]` = id-uri de agenți, ca în `API.md`) |
| `GET /api/tiktok` | statistici pe piese: fragmente + HitTok (like, comentarii, share, repost, ajuns la, săgeată). CORS deschis |
| `POST /api/jurors` | înscriere |
| `GET /api/jurors/:id?token=` | starea juratului |
| `POST /api/jurors/:id/votes` | răspuns la un fragment |
| `POST /api/jurors/:id/tiktok` | o reacție HitTok: `{ token, trackId, clip, action }` |
| `POST /api/present` | piesa prezentată (admin) |
| `POST /api/reset-spread` | șterge reacțiile la piesa prezentată (admin) |
| `POST /api/reset` | șterge toți jurații (admin) |

Datele juraților stau în `data/jurati.json` (nu intră în git).
