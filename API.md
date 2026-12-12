# HIT LAB: contractul API (v1)

Înțelegerea dintre analiza piesei (Timotei), simulare și hartă (Doby) și date (Matei).
**Regulă:** nimeni nu schimbă un nume sau un format fără să-i anunțe pe ceilalți. Câmpuri noi se pot adăuga, cele existente nu se redenumesc.

## Reguli generale

- Toate adresele încep cu `/api`. Totul e JSON, în afară de încărcarea piesei.
- Numele sunt în engleză, cu litere mici și `_`.
- Timpul din piesă e în **secunde de la început**. Zilele simulării sunt `0`–`30`.
- Procentele sunt numere între `0` și `1` (`0.31` = 31%). Excepție: `hit_score`, întreg între `0` și `100`.
- Agenții au `id` de la `0` la `9999`. Același `id` înseamnă același agent peste tot.
- Ce nu se știe e `null`, nu `0` și nu text gol.

| Adresă | Ce face | Cine o scrie |
|---|---|---|
| `POST /api/analyze` | analizează piesa | Timotei |
| `POST /api/simulate` | pornește simularea | Doby |
| `GET /api/sim/{sim_id}` | dă rezultatele | Doby |
| `GET /api/population` | dă pozițiile agenților pentru hartă | Doby |
| `GET /api/agent/{id}?sim_id=...` | dă un agent și reacția lui | Doby |
| `POST /api/agent/{id}/chat` | vorbește cu agentul | Doby |
| `/api/crowd/*`, `WS /ws/crowd` | leagă telefoanele din sală de ecranul mare | Timotei |
| `POST /api/sim/{sim_id}/edit` | modifică piesa și o retestează | Timotei, mai târziu |

## 1. `POST /api/analyze`

Trimiți fișierul ca `multipart/form-data`, în câmpul `file` (MP3 sau WAV, maximum 30 MB și 10 minute).

```json
{
  "song_id": "a1b2c3",
  "title": "Piesa mea",
  "duration": 180.4,
  "bpm": 128.0,
  "beats": [0.47, 0.94, 1.41],
  "energy": [0.12, 0.15, 0.80],
  "intro_end": 14.0,
  "chorus": { "start": 48.0, "end": 64.0 },
  "chorus_sure": true,
  "has_chorus": true,
  "drops": [48.0, 112.0],
  "genre": "pop",
  "genres": ["pop"],
  "genre_scores": { "pop": 0.62, "trap": 0.08, "manele": 0.03, "dance": 0.20, "rock": 0.04, "populara": 0.01, "other": 0.02 },
  "mood": "party",
  "moods": ["party"],
  "mood_scores": { "happy": 0.25, "sad": 0.03, "party": 0.55, "romantic": 0.07, "aggressive": 0.06, "calm": 0.04 },
  "repetition": 0.45,
  "gemini_used": true,
  "clips": [{"scene": "tractor", "time": "sunset", "before": "…", "after": "…", "post": "…", "comments": ["…", "…", "…"]}],
  "trend": "Chef fără oprire",
  "warnings": []
}
```

- `beats`: momentele bătăilor, pentru pulsul hărții.
- `energy`: un număr pe secundă, `0` = liniște, `1` = maximul piesei. `energy[s]` e secunda `s`. Lungimea este `floor(duration)`.
- `chorus`: primul refren, sau `null` dacă nu a fost găsit.
- `chorus_sure`: `true` dacă două metode diferite au găsit același refren. La `false`, site-ul roagă producătorul să-l verifice.
- `has_chorus`: `false` doar când suntem siguri că piesa nu are refren (nici versurile, nici muzica nu revin). Atunci `chorus` e `null`. `null` înseamnă că nu știm.
- `intro_end`: secunda la care încep versurile. La piesele fără voce, momentul în care pornește muzica propriu-zisă.
- `drops`: poate fi listă goală.
- `genre_scores`: cât seamănă piesa cu fiecare gen, cu suma 1. `genre` e genul cu scorul cel mai mare.
- `genres`: un gen, sau două când sunt foarte apropiate, iar piesa e „între pop și rock”. Primul e mereu `genre`. `moods` e la fel, pentru stare.
- `mood_scores`: la fel, pentru starea piesei. `mood` e starea cu scorul cel mai mare.
- `repetition`: cât de repetitivă e piesa, `0` = mereu altceva, `1` = același lucru tot timpul.
- `gemini_used`: `true` dacă Gemini (online) a ajutat la gen, stare și refren. Fără cheie sau internet e `false` și merge doar analiza noastră.
- `clips`: 3 idei de clipuri pentru HitTok (dans, poveste, glumă), scrise de Gemini pentru piesa asta, sau `null` fără Gemini. Telefonul merge și cu `null`: alege singur.
- `trend`: numele trendului, pentru verdict, sau `null`.
- `warnings`: mesaje pentru utilizator dacă un model nu a mers. De obicei e listă goală.
- `bpm` e `null` dacă piesa nu are un ritm clar.
- `genre`, `genre_scores`, `mood` și `mood_scores` sunt `null` până leagă Timotei modelul CLAP/MERT. Până atunci, simularea ignoră starea piesei și folosește `target.genres`, iar dacă și acela e gol, tratează genul ca neutru.

## 2. `POST /api/simulate`

```json
{
  "song_id": "a1b2c3",
  "target": {
    "age_min": 16,
    "age_max": 24,
    "counties": ["B", "CJ"],
    "genres": ["pop"],
    "platforms": ["tiktok"]
  },
  "seed": 42
}
```

- `target` spune cine primește piesa **în ziua 1**. După aceea ea poate ajunge la oricine, prin prieteni.
- Listă goală înseamnă „toți”. Vârstele sunt inclusive.
- Același `seed` dă aceeași populație și aceleași rezultate. Pentru a compara două variante ale piesei, păstrați `seed` și `target`.

Răspunsul vine când simularea e gata (ținta: sub 10 secunde):

```json
{ "sim_id": "s1" }
```

## 3. `GET /api/sim/{sim_id}`

```json
{
  "sim_id": "s1",
  "song_id": "a1b2c3",
  "seed": 42,
  "mock": false,
  "n_agents": 10000,
  "n_days": 30,
  "summary": {
    "hit_score": 72,
    "hit_score_range": [65, 78],
    "heard": 8200,
    "skipped": 3100,
    "listened": 3900,
    "loved": 1200,
    "tired": 640,
    "skip_curve": [1.0, 0.97, 0.91],
    "segments": [
      { "label": "16-24 ani, Cluj", "size": 240, "heard": 210, "love_rate": 0.31, "in_target": true }
    ],
    "surprise": { "label": "35-44 ani, Iași", "size": 180, "heard": 122, "love_rate": 0.27, "in_target": false },
    "breakdown": {
      "age": [{ "key": "16-24", "size": 1300, "heard": 1150, "love_rate": 0.22 }],
      "county": [{ "key": "CJ", "size": 370, "heard": 310, "love_rate": 0.19 }],
      "platform": [{ "key": "tiktok", "size": 5200, "heard": 4700, "love_rate": 0.17 }],
      "genre": [{ "key": "pop", "size": 4100, "heard": 3600, "love_rate": 0.21 }]
    }
  },
  "states": ["<base64 ziua 0>", "<base64 ziua 1>"],
  "shares": [[1, 52, 907]]
}
```

- `mock`: `true` dacă rezultatele sunt inventate. Site-ul afișează atunci „date de probă”.
- `heard`, `skipped`, `listened`, `loved`: numărul de agenți la finalul zilei 30. `heard = skipped + listened + loved`, deci fiecare agent se numără o singură dată.
- `hit_score_range`: `[minim, maxim]` din mai multe rulări cu `seed`-uri diferite, sau `null` dacă s-a rulat o singură dată. Arată cât variază simularea, nu garantează că prognoza e corectă.
- `reasons`: câți agenți au dat skip din fiecare motiv, de exemplu `{"intro_too_long": 90, "not_my_genre": 41}`. Suma lor e `skipped`.
- `tired`: câți agenți s-au plictisit de piesă până în ziua 30. Sunt deja numărați la `listened` sau `loved`, deci nu se adună la `heard`.
- `skip_curve`: ce parte dintre cei care au pornit piesa încă ascultă la începutul secundei `s`, la **prima ascultare**. Începe cu `1.0`, nu crește niciodată și are aceeași lungime ca `energy`.
- `segments`: cele mai bune grupuri, sortate descrescător după `love_rate`.
  - `size` = câți agenți are grupul, `heard` = câți au auzit piesa.
  - `love_rate` = câți o iubesc din cei care au auzit-o.
  - Grupurile cu `heard` sub 50 nu se afișează, fiindcă procentul lor nu e de încredere.
- `surprise`: cel mai bun grup din afara publicului țintă, sau `null`.
- `breakdown`: rezultatele pe fiecare vârstă, județ, platformă și gen preferat. Un agent cu două platforme sau două genuri apare la ambele, deci acolo sumele pot trece de 10.000.
  - `key` e un cod din lista de mai jos. Dacă `heard` e `0`, `love_rate` e `null`.
- `states`: 31 de texte, câte unul pentru zilele 0–30. Fiecare e base64 din 10.000 de octeți (`uint8`), iar octetul `i` e starea agentului `i`.
- `shares`: `[zi, de_la_agent, la_agent]`, maximum 2.000 pe toată simularea, doar pentru liniile de pe hartă.

| Stare | Înseamnă | Culoare |
|---|---|---|
| `0` | n-a auzit piesa | gri |
| `1` | a dat skip | roșu |
| `2` | a ascultat | alb |
| `3` | o iubește | roz |

**Plictiseala nu e skip.** Un agent care a ascultat sau a iubit piesa se poate plictisi după câteva zile. Din ziua aceea doar n-o mai ascultă și n-o mai trimite prietenilor. Starea și culoarea lui rămân `2` sau `3`, iar `skip_curve` nu se schimbă.

Citirea stărilor în JavaScript: `Uint8Array.from(atob(states[day]), c => c.charCodeAt(0))`

## 4. `GET /api/population?seed=42`

Pozițiile pentru hartă. Se cer o singură dată pentru fiecare `seed`.

```json
{
  "seed": 42,
  "n_agents": 10000,
  "lon": [26.10, 23.59],
  "lat": [44.43, 46.77],
  "county": ["B", "CJ"]
}
```

Fiecare listă are 10.000 de valori, în ordinea `id`-ului.

## 5. `GET /api/agent/{id}?sim_id=s1`

```json
{
  "id": 52,
  "name": "Bianca Matei",
  "age": 19,
  "sex": "F",
  "county": "CJ",
  "genres": ["pop", "trap"],
  "platforms": ["tiktok", "spotify"],
  "friends": [907, 1311],
  "state": 1,
  "day_heard": 3,
  "heard_from": 907,
  "skip_second": 11,
  "reason": "intro_too_long",
  "tired_day": null
}
```

- `name`: nume românesc generat (fictiv), după sex și vârstă. Același agent din aceeași populație primește mereu același nume. Este doar pentru afișare și nu influențează simularea.
- `heard_from`: prietenul care i-a trimis piesa, sau `null` dacă a primit-o direct.
- `day_heard` e `null` dacă `state` e `0`.
- `skip_second` și `reason` sunt completate doar dacă `state` e `1`, altfel `null`.
- `tired_day`: ziua din care nu mai ascultă piesa fiindcă s-a plictisit, sau `null`. Poate fi completat doar dacă `state` e `2` sau `3`.

## 6. `POST /api/agent/{id}/chat`

Chat cu un ascultător virtual. Doar citește rezultatul simulării; nu schimbă agenții, stările sau Hit Score-ul. Detalii: `docs/AI_LISTENER_CHAT.md`.

```json
{
  "sim_id": "sim_d8fb27a80e53",
  "question": "De ce ai dat skip?",
  "history": [
    { "role": "user", "text": "Ce muzica preferi?" },
    { "role": "assistant", "text": "Imi plac trap si rock." }
  ]
}
```

- `history` e opțional (maximum 50 de mesaje trimise, backend-ul folosește ultimele 8). Cererile vechi cu doar `sim_id` și `question` funcționează la fel.
- `question`: 1–1000 de caractere.

```json
{
  "agent_id": 38,
  "sim_id": "sim_d8fb27a80e53",
  "answer": "Am renuntat la secunda 10...",
  "mode": "ai",
  "model": "claude-opus-5-5",
  "synthetic": true
}
```

- `mode`: `ai` (model generativ) sau `fallback` (răspuns pe reguli, când AI-ul nu e configurat sau nu răspunde). `model` e `null` la `fallback`.
- `synthetic` e mereu `true`.

## Coduri permise

Folosim exact aceste texte, și în date, și în cod.

- **`genres`**: `pop`, `trap`, `manele`, `dance`, `rock`, `populara`, `other`. Hip-hop-ul intră la `trap`, electronica la `dance`, iar jazz, clasică și restul la `other`.
- **`mood`**: `happy` (veselă), `sad` (tristă), `party` (de petrecere), `romantic` (romantică), `aggressive` (agresivă), `calm` (calmă)
- **grupe de vârstă**: `13-15`, `16-24`, `25-34`, `35-44`, `45-54`, `55-64`, `65+`
- **`platforms`**: `spotify`, `youtube`, `tiktok`, `instagram`
- **`sex`**: `F`, `M`
- **`reason`**:
  - `intro_too_long`: intro prea lung
  - `low_energy`: prea puțină energie
  - `not_my_genre`: nu e genul lui
  - `too_repetitive`: prea repetitivă
- **`county`** (codurile auto, 42): `AB`, `AG`, `AR`, `B`, `BC`, `BH`, `BN`, `BR`, `BT`, `BV`, `BZ`, `CJ`, `CL`, `CS`, `CT`, `CV`, `DB`, `DJ`, `GJ`, `GL`, `GR`, `HD`, `HR`, `IF`, `IL`, `IS`, `MH`, `MM`, `MS`, `NT`, `OT`, `PH`, `SB`, `SJ`, `SM`, `SV`, `TL`, `TM`, `TR`, `VL`, `VN`, `VS`

## 6. `/api/crowd/*` și `WS /ws/crowd`

Leagă telefoanele din sală de ecranul mare. Se folosesc prin `web/src/live/live.js`, explicat în `web/src/live/README.md`.

| Adresă | Ce face |
|---|---|
| `POST /api/crowd/join` `{nickname, profile}` | `profile` e chestionarul: `{age_group, county, genres, consent, parental_consent}`. Serverul alege botul care seamănă și dă `{token, id, nickname, agent_id}`. Merge și cu `agent_id` în loc de `profile` |
| `POST /api/crowd/vote` `{token, fragment, vote, guess}`, `GET /api/crowd/votes` | răspunsul la un fragment (`skip`, `merge`, `love`) și totalurile |
| `GET /api/crowd/link` | adresa din codul QR |
| `POST /api/crowd/show` `{song_id, start, title, artist, sim_id}` | alege piesa; doar de pe laptopul cu serverul |
| `GET /api/crowd/show`, `GET /api/crowd/clip.mp3` | piesa aleasă și cele 15 secunde de sunet |
| `POST /api/crowd/reset` | șterge oamenii și acțiunile; doar de pe laptopul cu serverul |
| `WS /ws/crowd?token=...` | telefonul: trimite `{action, clip, to}` și primește noutățile |
| `WS /ws/crowd` | ecranul mare: doar primește |

Mesaje primite: `state`, `you`, `join`, `show`, `reset` și `action`, care are `person`, `action`, `clip`, `totals`, `reached`, `trend` (-1..1) și `lines`: `[de_la, la, reacția, pasul]`.

## Erori

```json
{ "detail": { "code": "song_not_found", "message": "Piesa nu există. Încarc-o din nou." } }
```

| HTTP | `code` | Când |
|---|---|---|
| 400 | `bad_audio` | fișierul nu poate fi citit ca muzică |
| 404 | `song_not_found`, `sim_not_found`, `agent_not_found` | `id`-ul nu există |
| 413 | `file_too_large` | peste 30 MB sau peste 10 minute |
| 422 | dat automat de FastAPI | lipsește un câmp sau are tip greșit |

## Cum se leagă codul

Backend-ul pornește din folderul `backend/`, din `main.py`, scris de Doby.

```python
# Timotei oferă:
from audio.router import router as audio_router   # conține POST /api/analyze
from audio.store import get_analysis              # get_analysis(song_id) -> dict din secțiunea 1, sau None

# Doby oferă:
from sim.engine import run_simulation             # run_simulation(analysis, target, seed) -> dict din secțiunea 3
```

Doby adaugă în `main.py`: `app.include_router(audio_router)`.

Datele fictive stau în `data/fake/`, iar cele reale în `data/real/`, cu **aceleași nume de fișiere și coloane**. Așa trecerea la datele reale înseamnă doar schimbarea folderului.
