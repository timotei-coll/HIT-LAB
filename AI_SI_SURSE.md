# HIT-LAB: biblioteci, date și instrumente AI folosite

Acest fișier răspunde cerinței din Regulamentul HACKSTAGE 2026, Art. 5.2: bibliotecile, componentele open-source, seturile de date și instrumentele AI folosite, plus ce parte a proiectului a fost generată sau asistată de AI.

Echipa: Timotei Crețu, Andrei Barna, Matei Andronic.

## 1. Ce a fost generat sau asistat de AI

| Parte a proiectului | Cine a făcut-o | Rolul AI-ului |
|---|---|---|
| Ideea, conceptul și fluxul aplicației | echipa | fără AI |
| Textele și designul site-ului | echipa, cu Claude Code | asistate de Claude Code |
| Alegerea surselor de date și a ipotezelor de simulare | echipa | căutarea și prelucrarea surselor (`data/raw/`), asistate de ChatGPT (OpenAI). Sursele au fost verificate de echipă și documentate în fișierele `SOURCES_*.md` |
| Cei 10.000 de ascultători virtuali (agenții), prietenii dintre ei, simularea pe 30 de zile, API-ul ei și prima hartă 2D (`backend/sim/`, `web/map3d/`) | Andrei Barna (Doby), cu ChatGPT | cod scris cu ajutorul ChatGPT (OpenAI), testat de Andrei. Jurnalul lui de lucru este în `docs/CONVERSATII-HIT-LAB.md`, secțiunea 3 |
| Restul codului (analiza piesei, sala live, site-ul React, modulul de juriu Node.js) | echipa, cu Claude Code | cod scris în mare parte cu Claude Code (Anthropic, modelul Claude Opus 5.5), verificat și testat de echipă. Commit-urile făcute așa sunt marcate cu `Co-Authored-By: Claude Opus 5.5` |
| Textele clipurilor HitTok (idei de trend, descrieri, comentarii) | Gemini, în timpul rulării | generate automat pentru fiecare piesă. Fără Gemini, aplicația alege dintre scenele pregătite de noi |
| Răspunsurile din chat-ul cu ascultătorii virtuali | Gemini, în timpul rulării | generate pe baza fișei ascultătorului virtual (vârstă, județ, gusturi). Oamenii virtuali nu sunt persoane reale |
| Scenele și personajele din HitTok | desenate prin cod | nu sunt imagini generate cu AI și nu reprezintă persoane reale. Codul care le desenează e scris cu Claude Code |
| Cele 5 treceri video dintre pagini (`web/public/trecere/`) | Kling | videouri generate cu AI, pornind de la cadre din site |
| Prezentarea, harta 3D și efectele ei (`web/src/scena/`, `web/src/tara/`) | echipa, cu Claude Code | cod scris în mare parte cu Claude Code, după ideile și corecturile echipei |
| Videoul de intrare în site | Text Match Cut | efect de montaj cu text (tranziție de tip „match cut”) |

Conținutul creat cu AI este marcat în aplicație, conform Art. 9.2:
- **Pagina de telefon a juriului** (`juriu/public/jurat.html`) afișează, deasupra clipurilor HitTok: „Clipuri simulate, cu personaje fictive. Scenele și textele au fost create cu ajutorul AI.”
- **Chat-ul cu ascultătorii** (`web/map3d/AgentChat.jsx`) marchează fiecare răspuns cu „AI response” sau „Rule-based response” și cu eticheta „Synthetic”, plus o notă că ascultătorul e virtual și are un nume fictiv.
- **HitTok** (`web/src/hittok/`): fiecare clip are semnul „Generat cu AI”, iar comentariile au o notă.
- **Prezentarea** (`web/src/scena/`): „Video generat cu AI” pe trecerile Kling, „Analiză făcută cu AI” la sunet și „Personaj virtual, răspunsuri AI” la discuție.

**Ramura `doby-sim-map`** (simularea, harta, chat-ul cu ascultătorii și panoul „Ce-ar fi dacă”) a pornit cu ajutorul ChatGPT: agenții, prietenii, simularea, prima hartă 2D și începutul chat-ului. Părțile adăugate ulterior (răspunsurile AI din chat, numele și panoul „Ce-ar fi dacă”) au fost scrise cu Claude Code (Claude Opus 5.5). Tot codul a fost verificat și testat de echipă. În timpul rulării:
- **Chat-ul cu ascultătorii virtuali** folosește Gemini (`gemini-flash-latest`) sau Claude (`claude-opus-5-5`), doar dacă backend-ul are o cheie API. AI-ul primește numai fișa sintetică a ascultătorului virtual și rezultatul simulării, fără date personale reale. Fără cheie, răspunsurile vin din reguli scrise de echipă.
- **Numele ascultătorilor virtuali** sunt generate prin cod, cu o regulă fixă, din liste de prenume și nume românești. Nu sunt generate cu AI și nu aparțin unor persoane reale.
- **Simularea și panoul „Ce-ar fi dacă”** nu folosesc AI. Rezultatele vin din modelul de simulare scris de echipă. Panoul compară rezultatul cu setul de date Deezer Ex2Vec doar orientativ, nu ca validare.

## 2. Modele AI preantrenate (analiza piesei)

| Model | Pentru ce | Sursă |
|---|---|---|
| Beat This! (`beat-this`, checkpoint `final0`) | bătăi și măsuri | open-source |
| Demucs (`htdemucs`) | separarea instrumentelor | open-source, Meta |
| All-In-One (`taejunkim/allinone`) | părțile piesei (refren, strofă) | open-source, Hugging Face |
| Whisper large-v3-turbo (`deepdml/faster-whisper-large-v3-turbo-ct2`) | versurile cântate | open-source, OpenAI, varianta CTranslate2 |
| CLAP (`laion/larger_clap_music_and_speech`) | genul și starea piesei | open-source, LAION |
| `paraphrase-multilingual-MiniLM-L12-v2` | analiza versurilor | open-source, sentence-transformers |
| `genre_mood.npz` | genul și starea, adaptat pe muzică românească | antrenat de echipă peste CLAP, pe 50 de piese românești. Genul și starea fiecărei piese au fost notate manual de Timotei, ascultând piesele. Lista celor 50 de piese a fost făcută cu ajutorul Claude |
| Gemini (`gemini-4-hydrogen`) | a doua părere la gen, stare și refren, combinată cu modelul nostru; ideile de clipuri. Refren corect din 17 piese: analiza noastră 13, Gemini 12, împreună 15 | API Google, plătit, opțional |
| Gemini (`gemini-flash-latest`) sau Claude (`claude-opus-5-5`) | chat-ul cu ascultătorii virtuali | API Google sau Anthropic, opțional |

## 3. Biblioteci și componente open-source

**Backend (Python):** FastAPI, Uvicorn, websockets, httpx, python-multipart, NumPy, pandas, librosa, soundfile, soxr, PyTorch, torchaudio, transformers (Hugging Face), demucs, beat-this, all-in-one-infer, faster-whisper, shapely, anthropic (SDK), pytest.

**Site (JavaScript):** React, React DOM, Vite, three.js, @react-three/fiber, @react-three/drei, @react-three/postprocessing, GSAP, fonturile Inter și Space Grotesk (Fontsource), ESLint.

**Modulul de juriu (`juriu/`):** Node.js, fără biblioteci externe. Generatorul de coduri QR (`juriu/public/qr.js`) e scris de echipă după standardul ISO/IEC 18004, urmând implementarea de referință a lui Project Nayuki (licență MIT).

Toate bibliotecile sunt folosite conform licențelor lor (MIT, BSD, Apache 2.0 etc.). Versiunile exacte sunt în `backend/requirements.txt` și `web/package.json`.

## 4. Seturi de date

Detaliile complete (linkuri, ani, prelucrări, limite) sunt în fișierele `SOURCES_*.md` din `backend/data/real/` și `data/raw/`.

| Date | Sursă | Folosire |
|---|---|---|
| Populația pe județe, vârstă și sex | INS, Recensământul Populației și Locuințelor 2021 (tabelele 1.02 și 1.22) | cei 10.000 de oameni virtuali, între 16 și 64 de ani |
| Localitățile | INS RPL 2021, prelucrare Dorin Spoaller (GitHub `recensamant-ro-2011-2021`) | poziția oamenilor virtuali pe hartă |
| Granițele județelor | World Bank, geoBoundaries gbOpen ROU ADM1 (CC BY 4.0) | harta României |
| Relieful hărții 3D | Terrain Tiles (date reale de altitudine) | relieful României pe harta 3D |
| Ascultarea muzicii online | Eurostat ISOC_CI_AC_I, 2024 | cine ascultă muzică online, pe vârste |
| Consumul cultural | INCFC, Barometrul de Consum Cultural 2025 | cât de mulți ascultă muzică |
| Platforme și genuri pe vârste | sondaje publice (detalii în `SOURCES_behavior*.md`) | aproximări pentru Spotify, YouTube, TikTok și genuri |
| Prietenii dintre oameni | studii publicate (Pew Research, Bailey et al. 2020 și altele, în `SOURCES_network_v2.md`) | rețeaua de prieteni; ponderile exacte sunt ipoteze ale echipei |
| Retenția ascultătorilor | Deezer Research, setul de date Ex2Vec (Zenodo, 2023) | comparația din panoul „What-if” |
| Clasamente muzicale România | Artıktay (2026), clasamente YouTube și Spotify pe 43 de țări | referință pentru piese reale |
| Artiști și genuri | MusicBrainz, Wikidata, ListenBrainz | date despre artiști |

**Ipoteze ale echipei:** unde nu există date publice (de exemplu, cât de des dă cineva share sau câți prieteni are), valorile sunt estimate de echipă și marcate în date ca presupuneri (`assumption`).

## 5. Muzica folosită în demonstrație

Cele 3 piese pregătite în site: „Full Option” (Minelli), „Ae” (Carla's Dreams) și „La Galop” (The Motans). În repository sunt doar analizele lor, nu și muzica.

Modulul de juriu folosește 8 fragmente de 10 secunde din piese ale artiștilor The Motans, Emaa, Inna, Rareș, Erika Isac și Irina Rimes. Fragmentele **nu sunt incluse în repository**, din cauza drepturilor de autor. Conform Art. 9.1, se folosesc doar piese ale artiștilor din portofoliul Global Records, exclusiv pentru eveniment.

Toți cei 6 artiști apar pe pagina oficială Global Records, „Our Artists” (https://globalrecords.com/our-artists/), verificată pe 13 decembrie 2026. „Taj Mahal” este publicată pe canalul oficial de YouTube al lui rares, cu Lazy Ed și Costel Biju ca invitați.

## 6. Date personale

Pagina de telefon a juriului cere doar o poreclă, grupa de vârstă, județul și genurile preferate, fără nume real și cu bifă de acord. Nu se trimit date personale reale către instrumente AI (Art. 9.5). Oamenii virtuali din simulare sunt fictivi.
