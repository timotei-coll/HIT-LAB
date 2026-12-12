# AI Listener Chat

Când selectezi un agent pe hartă, poți vorbi cu el despre reacția lui la melodie. Agentul răspunde la persoana întâi, folosind numai datele din simulare și din analiza audio.

**Agenții sunt sintetici.** Nu reprezintă persoane reale și nici opiniile unor persoane reale. Feedback-ul este generat pe baza unui agent virtual și este marcat în interfață ca „Synthetic”.

Fiecare agent are un **nume românesc generat** (`backend/sim/names.py`), ales după sex și vârstă din prenume și nume frecvente. Numele sunt fictive: orice asemănare cu persoane reale este întâmplătoare. Același agent primește mereu același nume, iar numele nu influențează simularea.

## Cum funcționează

1. Frontend-ul (`web/map3d/AgentChat.jsx`) trimite la `POST /api/agent/{id}/chat` întrebarea, `sim_id` și ultimele mesaje din conversație.
2. Backend-ul (`backend/main.py`) citește agentul cu `agent_details()`, trăsăturile sintetice din `SIMULATIONS[sim_id]["_internal"]["agents"]` (energie preferată, BPM preferat, răbdare la intro, probabilitate de distribuire) și analiza melodiei cu `find_analysis()`.
3. `backend/sim/agent_chat.py` construiește o **fișă de fapte**: profil, rezultat final, analiză audio și deducții directe (a auzit sau nu refrenul, a trecut sau nu de intro, se potrivește sau nu genul).
4. Modelul AI primește fișa și reguli stricte: nu inventează date, nu schimbă rezultatele, nu evaluează părți pe care agentul nu le-a ascultat, separă faptele de interpretări și de ce nu se știe, iar sugestiile sunt ipoteze.
5. Dacă AI-ul nu este configurat, depășește timpul (20 s), refuză sau dă eroare, răspunde **fallback-ul pe reguli** (`fallback_answer`). Răspunsul are `mode: "fallback"`.

Modelul este apelat **doar când se trimite o întrebare**. Cei 10.000 de agenți nu rulează permanent un model.

Chatul descrie **rezultatul final al simulării (ziua 30)**, nu ziua selectată pe slider.

## Providerul AI

Sunt suportați doi provideri. Backend-ul îl alege automat după cheia găsită:

| Provider | Cost | Model implicit | Cheie |
|---|---|---|---|
| **Google Gemini** (recomandat pentru hackathon) | nivel gratuit, cu limite de cereri | `gemini-flash-latest` | `GEMINI_API_KEY`, de la aistudio.google.com („Get API key”) |
| **Anthropic Claude** | plătit (circa 1–2 cenți pe întrebare) | `claude-opus-5-5`, cu `effort: "low"` | `ANTHROPIC_API_KEY`, de la console.anthropic.com |

- Dacă există ambele chei, se folosește Gemini. Fără nicio cheie, răspund doar regulile.
- Pe nivelul gratuit, Google poate folosi datele trimise pentru îmbunătățirea produselor sale. Noi trimitem doar profiluri sintetice și analiza piesei.
- Limitele planului gratuit se pot schimba; verificați-le înainte de demo. La depășirea limitei, chatul trece automat pe răspunsurile pe reguli.

### Configurare (Windows / PowerShell)

Cheia se păstrează **doar în backend**, în fișierul `backend\.env`, citit automat la pornire și ignorat de Git.

```powershell
cd C:\Users\Andrei\HIT-LAB\backend
notepad .env
```

Conținutul fișierului `.env` (o singură linie):

```
GEMINI_API_KEY=cheia-de-la-google
```

După orice modificare a fișierului `.env`, backend-ul trebuie repornit. O variabilă setată direct în terminal are prioritate față de `.env`.

Variabile opționale:

| Variabilă | Implicit | Rol |
|---|---|---|
| `HITLAB_AI_PROVIDER` | `auto` | `gemini`, `anthropic` sau `off` (numai reguli) |
| `HITLAB_AI_MODEL` | după provider | alt model Gemini sau Claude |
| `HITLAB_AI_EFFORT` | `low` | doar Claude: `low` / `medium` / `high` |
| `HITLAB_AI_TIMEOUT` | `20` | secunde până la fallback |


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
