# HIT-LAB

**Testează o piesă înainte de lansare, pe o Românie virtuală cu 10.000 de ascultători.**

Încarci o piesă. Un AI antrenat pe muzică îi găsește ritmul, refrenul, genul și starea. Apoi 10.000 de oameni virtuali, construiți din statistici publice despre România, o ascultă, îi dau skip sau o trimit prietenilor. Producătorul vede un scor, unde pleacă oamenii și cum se răspândește piesa pe hartă, înainte să cheltuie bani pe promovare.

Proiect realizat la HACKSTAGE 2026, 12–13 decembrie, de **Timotei Crețu, Andrei Barna și Matei Andronic**.

## Unde găsești totul

| Ce | Unde |
|---|---|
| **Demo live** | **[Deschide HIT-LAB](https://realtor-several-understanding-some.trycloudflare.com)** (merge cât timp laptopul echipei e pornit) |
| **Video demo** (2:20, fără sunet) | [vezi sau descarcă](https://github.com/timotei-coll/HIT-LAB/raw/main/docs/demo/HIT-LAB-demo.mp4) |
| **Prezentarea** | [PDF](docs/prezentare/HIT-LAB-prezentare.pdf) sau [PowerPoint](docs/prezentare/HIT-LAB-prezentare.pptx) |
| **Conversațiile echipei cu AI** | [docs/CONVERSATII-HIT-LAB.md](docs/CONVERSATII-HIT-LAB.md) |
| **Biblioteci, date și AI folosite** | [AI_SI_SURSE.md](AI_SI_SURSE.md) |

![Analiza piesei: refrenul și momentele în care oamenii pleacă](docs/poze/sunet.jpg)
![Piesa se răspândește pe hartă timp de 30 de zile](docs/poze/harta.jpg)

## Ce poate face

1. **Piesa și sunetul:** alegi una dintre cele 3 piese pregătite sau încarci alta. Vezi părțile piesei, refrenul și curba care arată când se plictisesc oamenii.
2. **Publicul:** alegi vârsta și zona din țară către care trimiți piesa.
3. **„Ce-ar fi dacă?”:** muți refrenul sau schimbi promovarea și compari rezultatele.
4. **Cele 30 de zile:** piesa circulă pe harta 3D, de la prieten la prieten. Apeși pe orice om, îi vezi povestea și vorbești cu el.
5. **Juriul live:** scanezi codul QR, apari pe hartă ca o lumină aurie și reacționezi la 3 clipuri „HitTok”. Reacțiile schimbă pe loc rezultatul de pe ecran.
6. **Câștigătorul:** clipul care a prins cel mai bine la sală.

Te muți între pagini cu **Space** sau cu butoanele.

## Încearcă site-ul

**[Deschide HIT-LAB](https://realtor-several-understanding-some.trycloudflare.com)** (13 decembrie 2026)

Site-ul rulează pe laptopul echipei, deci linkul merge cât timp laptopul e pornit. Fiecare vizitator primește camera lui: codul QR de pe ecran duce telefonul exact în sesiunea pe care o vede. Merge cel mai bine pe laptop, în Chrome sau Edge.

## Cum funcționează

| Parte | Ce face | Unde |
|---|---|---|
| Analiza piesei | bătăi, refren, voce, versuri, gen și stare | `backend/audio/` |
| Populația și simularea | 10.000 de ascultători, rețeaua de prieteni, răspândirea pe 30 de zile | `backend/sim/` |
| Sala live | camere, reacții și legătura cu telefoanele (WebSocket) | `backend/crowd/`, `web/src/live/` |
| Prezentarea | paginile, harta 3D și trecerile video | `web/src/scena/`, `web/src/tara/` |
| Telefonul juratului | chestionarul și HitTok | `web/jurat.html`, `web/src/jury/`, `web/src/hittok/` |
| Panoul producătorului | prima variantă, cu scor și grafice | `web/index.html`, `web/src/producer/` |
| Modulul de juriu separat | varianta inițială, cu server propriu | `juriu/` |

Interfața dintre server și site este descrisă în [API.md](API.md).

### Două AI-uri care se completează

1. **Modelul nostru**, antrenat pe 50 de piese românești, notate de noi după gen și stare. Pornește de la CLAP, un model open-source. Testat doar pe artiști pe care nu îi întâlnise, a nimerit genul la 37 din 50 de piese (înainte de antrenare, 31) și starea la 25 din 50 (înainte, 15).
2. **Gemini** (Google), folosit plătit, prin API, ca a doua părere.

Niciunul nu e perfect singur, dar împreună merg mai bine:

| Test | Doar analiza noastră | Doar Gemini | Împreună |
|---|---|---|---|
| Refrenul corect, din 17 piese | 13 | 12 | **15** |
| Genul corect, din 25 de piese | 19 | – | **20** |
| Starea corectă, din 25 de piese | 13 | – | **15** |

Testele sunt mici, deci cifrele sunt orientative. Precizia crește dacă antrenăm modelul pe mai multe piese. Fără cheie Gemini, aplicația folosește doar analiza noastră.

## Instalare

Ai nevoie de **Windows, Python 3.13 și Node.js 22 sau mai nou**. În PowerShell, din folderul proiectului:

```powershell
py -3.13 -m venv backend\.venv
backend\.venv\Scripts\python -m pip install -r backend\requirements-site.txt
cd web; npm ci; npm run build; cd ..
```

Pornești doar pe calculatorul tău:

```powershell
backend\.venv\Scripts\python -m uvicorn main:app --app-dir backend --port 8030
```

Apoi deschizi http://localhost:8030/scena.html.

**Cu link public și cod QR:** instalezi `winget install Cloudflare.cloudflared`, apoi dai dublu clic pe `PORNESTE-HITLAB.bat`. Linkul este nou la fiecare pornire și merge cât timp fereastra rămâne deschisă.

**Ca să analizezi piese noi:** instalezi și `backend\requirements.txt` (PyTorch și modelele AI, câțiva GB; recomandat cu placă video NVIDIA).

**Opțional:** pui `GEMINI_API_KEY=...` în `backend\.env` pentru a doua părere la analiza piesei și pentru răspunsuri AI în discuția cu ascultătorii. Fără cheie, merge doar analiza noastră, iar ascultătorii răspund după reguli scrise de noi.

**Muzica nu este în repository**, din cauza drepturilor de autor. Fără ea, simularea și harta celor 3 piese pregătite merg, dar nu se aude muzica și nu pornesc clipurile de pe telefoane.

## Teste

```powershell
backend\.venv\Scripts\python -m pip install -r backend\requirements.txt
cd backend; .venv\Scripts\python -m pytest
```

## Biblioteci, date și AI folosite (Regulament, Art. 5.2)

Lista completă, cu surse, licențe și rolul fiecărui instrument, este în **[AI_SI_SURSE.md](AI_SI_SURSE.md)**. Pe scurt:

- **Biblioteci și componente open-source:** FastAPI, NumPy, pandas, Shapely, PyTorch, librosa, React, Vite, three.js, React Three Fiber, GSAP.
- **Modele AI open-source pentru sunet:** Beat This!, Demucs, All-In-One, Whisper și CLAP.
- **Date:** INS (Recensământul 2021), Eurostat, Barometrul de Consum Cultural, geoBoundaries, Deezer Ex2Vec, MusicBrainz și altele.
- **Instrumente AI:** Claude Code (cea mai mare parte a codului), ChatGPT (codul agenților și al simulării, căutarea surselor), Gemini, plătit prin API (analiza piesei, ideile de clipuri și discuțiile), Kling (trecerile video).

**Ce este făcut cu AI:**
- Codul a fost scris în mare parte cu Claude Code, iar agenții și simularea cu ajutorul ChatGPT. Tot codul a fost verificat și testat de echipă.
- Cele 5 treceri video dintre pagini sunt generate cu Kling.
- Răspunsurile ascultătorilor virtuali pot fi scrise de Gemini.
- Ideea, conceptul și alegerea datelor și a ipotezelor sunt ale echipei.

Conținutul generat cu AI este marcat în site.

## Limite

- Rezultatele sunt o **simulare**, nu o predicție garantată. Unde nu există date publice, am folosit ipoteze, marcate ca atare în date.
- Ascultătorii sunt fictivi. Numele lor sunt generate din liste.
- De la jurați cerem doar o poreclă, grupa de vârstă, județul și genurile preferate. Porecla și reacțiile stau doar în memoria serverului și dispar la oprire.
