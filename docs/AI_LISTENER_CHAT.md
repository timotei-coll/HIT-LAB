# AI Listener Chat

Când selectezi un agent pe hartă, poți vorbi cu el despre reacția lui la melodie. Agentul răspunde la persoana întâi, folosind numai datele din simulare și din analiza audio.

**Agenții sunt sintetici.** Nu reprezintă persoane reale și nici opiniile unor persoane reale. Feedback-ul este generat pe baza unui agent virtual și este marcat în interfață ca „Synthetic”.

## Cum funcționează

1. Frontend-ul (`web/map3d/AgentChat.jsx`) trimite la `POST /api/agent/{id}/chat` întrebarea, `sim_id` și ultimele mesaje din conversație.
2. Backend-ul (`backend/main.py`) citește agentul cu `agent_details()`, trăsăturile sintetice din `SIMULATIONS[sim_id]["_internal"]["agents"]` (energie preferată, BPM preferat, răbdare la intro, probabilitate de distribuire) și analiza melodiei cu `find_analysis()`.
3. `backend/sim/agent_chat.py` construiește o **fișă de fapte**: profil, rezultat final, analiză audio și deducții directe (a auzit sau nu refrenul, a trecut sau nu de intro, se potrivește sau nu genul).
4. Modelul AI primește fișa și reguli stricte: nu inventează date, nu schimbă rezultatele, nu evaluează părți pe care agentul nu le-a ascultat, separă faptele de interpretări și de ce nu se știe, iar sugestiile sunt ipoteze.
5. Dacă AI-ul nu este configurat, depășește timpul (20 s), refuză sau dă eroare, răspunde **fallback-ul pe reguli** (`fallback_answer`). Răspunsul are `mode: "fallback"`.

Modelul este apelat **doar când se trimite o întrebare**. Cei 10.000 de agenți nu rulează permanent un model.

Chatul descrie **rezultatul final al simulării (ziua 30)**, nu ziua selectată pe slider.

## Providerul AI

- Provider: **Anthropic Claude**, prin SDK-ul oficial Python `anthropic` (`backend/requirements.txt`).
- Model implicit: `claude-opus-5-5`, cu `effort: "low"` pentru răspunsuri scurte și rapide.
- Este activat fallback-ul server-side pentru refuzuri (`fallbacks: "default"`).
- Cost orientativ: aproximativ 2.000 de tokeni la intrare și câteva sute la ieșire pentru o întrebare, adică în jur de 1–2 cenți la tarifele publice ($4 / $20 per milion de tokeni). Verificați tarifele și limitele contului vostru înainte de demo.

### Configurare (Windows / PowerShell)

Cheia API se păstrează **doar în backend**, ca variabilă de mediu. Nu se scrie în cod și nu se publică pe GitHub.

Varianta recomandată este fișierul `backend\.env`, citit automat la pornirea backend-ului. Fișierul este ignorat de Git.

```powershell
cd C:\Users\Andrei\HIT-LAB\backend
.\.venv\Scripts\python.exe -m pip install anthropic==2.20.0
notepad .env
```

Conținutul fișierului `.env`:

```
ANTHROPIC_API_KEY=cheia-voastra
```

O variabilă setată direct în terminal (`$env:ANTHROPIC_API_KEY = "..."`) are prioritate față de `.env`.

Variabile opționale:

| Variabilă | Implicit | Rol |
|---|---|---|
| `HITLAB_AI_PROVIDER` | `anthropic` | `off` = numai răspunsuri pe reguli |
| `HITLAB_AI_MODEL` | `claude-opus-5-5` | modelul Claude folosit |
| `HITLAB_AI_EFFORT` | `low` | `low` / `medium` / `high` |
| `HITLAB_AI_TIMEOUT` | `20` | secunde până la fallback |

Fără cheie, chatul funcționează numai în modul fallback.

## Ce date ajung la provider

Doar profilul **sintetic** al agentului (vârstă, cod județ, genuri, platforme, preferințe generate) și analiza audio a piesei (titlu, BPM, energie, intro, refren, repetitivitate, gen, mood). Nu se trimit date personale reale și nici fișierul audio.

## Limitări

- Analiza audio nu conține voce, versuri, instrumente sau mixaj. Agentul spune că aceste caracteristici nu sunt disponibile.
- Pentru Listened și Loved, simularea nu înregistrează un motiv exact. Agentul poate menționa doar potrivirile din profil, ca interpretare.
- Istoricul conversației există doar în browser și se resetează când schimbi agentul sau simularea. Backend-ul folosește ultimele 8 mesaje, fiecare de maximum 600 de caractere.
- Numărul de distribuiri ale unui agent poate fi incomplet, deoarece simularea păstrează cel mult 2.000 de distribuiri.
- Fallback-ul recunoaște întrebările după cuvinte-cheie. Întrebările necunoscute primesc răspunsul standard „nu am suficiente informații”.

## Asistență AI în implementare

Codul pentru chat (backend, componenta React, stiluri și documentație) a fost scris cu ajutorul unui asistent AI (Claude Code) și a fost verificat și testat de echipă.
