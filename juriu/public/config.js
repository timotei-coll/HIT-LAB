/*
 * Configurarea modulului „Juriu QR”.
 * Fișierul e folosit și de server (Node), și de browser, ca să existe o singură sursă de adevăr.
 * Aici schimbi piesele, genurile muzicale și vârsta minimă.
 */
(function (root) {
  const CONFIG = {
    EVENT_NAME: 'HIT-LAB',

    // Dacă e false, juratul nu vede titlul/artistul: ascultă „pe nevăzute”.
    SHOW_TRACK_TITLES: false,

    // Câte piese primește fiecare jurat. Serverul le alege aleatoriu din TRACKS:
    // niciodată aceeași piesă de două ori la același jurat, cât mai variat ca gen,
    // și echilibrat între jurați (piesele ascultate de mai puțini oameni au prioritate).
    TRACKS_PER_JUROR: 3,

    // Toate piesele. Fișierele mp3 sunt în public/audio/ (fragmente de 10 secunde, deja tăiate).
    // start = secunda din fișier de la care pornește, duration = câte secunde se aude.
    // genre = genul real al piesei, ca să vedem cine a ghicit.
    TRACKS: [
      // hitScore: Hit Score-ul din simulatorul HIT-LAB (backend/sim/engine.py, public: toți, seed 42; 3 rulări: 33–35),
      // pe analiza din data/examples/analysis-the-motans-la-galop.json. null = piesa n-are încă analiză.
      { id: 't1', title: 'La Galop', artist: 'The Motans', genre: 'Pop', mood: 'happy', src: 'audio/01-pop-the-motans-la-galop.mp3', start: 0, duration: 10, hitScore: 35, hitScoreRange: [33, 35] },
      { id: 't2', title: 'Noaptea', artist: 'EMAA', genre: 'Pop', mood: 'sad', src: 'audio/02-pop-emaa-noaptea.mp3', start: 0, duration: 10 },
      { id: 't3', title: 'Morenito', artist: 'INNA', genre: 'Dance', mood: 'party', src: 'audio/03-dance-inna-morenito.mp3', start: 0, duration: 10 },
      { id: 't4', title: 'Taj Mahal', artist: 'rareș x Lazy Ed x Costel Biju', genre: 'Manele', mood: 'party', src: 'audio/04-manele-rares-taj-mahal.mp3', start: 0, duration: 10 },
      { id: 't5', title: 'YO', artist: 'Erika Isac', genre: 'Trap', mood: 'aggressive', src: 'audio/05-trap-erika-isac-yo.mp3', start: 0, duration: 10 },
      { id: 't6', title: 'Lumea toată', artist: 'Erika Isac x M.G.L.', genre: 'Trap', mood: 'romantic', src: 'audio/06-trap-erika-isac-lumea-toata.mp3', start: 0, duration: 10 },
      { id: 't7', title: 'Există', artist: 'Irina Rimes', genre: 'Rock', mood: 'happy', src: 'audio/07-rock-irina-rimes-exista.mp3', start: 0, duration: 10 },
      { id: 't8', title: 'Cu Surorile', artist: 'Irina Rimes', genre: 'Populară', mood: 'party', src: 'audio/08-populara-irina-rimes-cu-surorile.mp3', start: 0, duration: 10 },
    ],

    // „Ce muzică asculți?” la înscriere (se pot alege mai multe).
    GENRES: ['Pop', 'Dance', 'Rock', 'Trap', 'Manele', 'Populară', 'Other'],

    // „Ce gen muzical crezi că este?” la fiecare melodie (se alege unul).
    GUESS_GENRES: ['Pop', 'Dance', 'Rock', 'Trap', 'Manele', 'Populară', 'Alt gen', 'Nu sunt sigur'],

    // „Cum ți se pare melodia?”
    REACTIONS: [
      { id: 'skip', label: 'Skip' },
      { id: 'merge', label: 'Merge' },
      { id: 'love', label: 'O iubesc' },
    ],

    // Grupele de vârstă. `parental: true` = cerem și acordul unui părinte (GDPR, România: sub 16 ani).
    AGE_GROUPS: [
      { id: 'u16', label: 'Sub 16', parental: true },
      { id: '16-18', label: '16–18' },
      { id: '19-24', label: '19–24' },
      { id: '25-34', label: '25–34' },
      { id: '35-44', label: '35–44' },
      { id: '45+', label: '45+' },
    ],

    // Reședințele de județ (coordonate aproximative), folosite pentru a pune punctul pe hartă.
    COUNTIES: [
      { code: 'AB', name: 'Alba', lat: 46.07, lon: 23.58 },
      { code: 'AR', name: 'Arad', lat: 46.18, lon: 21.31 },
      { code: 'AG', name: 'Argeș', lat: 44.86, lon: 24.87 },
      { code: 'BC', name: 'Bacău', lat: 46.57, lon: 26.91 },
      { code: 'BH', name: 'Bihor', lat: 47.07, lon: 21.92 },
      { code: 'BN', name: 'Bistrița-Năsăud', lat: 47.13, lon: 24.49 },
      { code: 'BT', name: 'Botoșani', lat: 47.75, lon: 26.67 },
      { code: 'BV', name: 'Brașov', lat: 45.65, lon: 25.6 },
      { code: 'BR', name: 'Brăila', lat: 45.27, lon: 27.96 },
      { code: 'B', name: 'București', lat: 44.43, lon: 26.1 },
      { code: 'BZ', name: 'Buzău', lat: 45.15, lon: 26.82 },
      { code: 'CS', name: 'Caraș-Severin', lat: 45.3, lon: 21.89 },
      { code: 'CL', name: 'Călărași', lat: 44.2, lon: 27.33 },
      { code: 'CJ', name: 'Cluj', lat: 46.77, lon: 23.59 },
      { code: 'CT', name: 'Constanța', lat: 44.18, lon: 28.63 },
      { code: 'CV', name: 'Covasna', lat: 45.86, lon: 25.79 },
      { code: 'DB', name: 'Dâmbovița', lat: 44.92, lon: 25.46 },
      { code: 'DJ', name: 'Dolj', lat: 44.32, lon: 23.8 },
      { code: 'GL', name: 'Galați', lat: 45.44, lon: 28.05 },
      { code: 'GR', name: 'Giurgiu', lat: 43.9, lon: 25.97 },
      { code: 'GJ', name: 'Gorj', lat: 45.04, lon: 23.27 },
      { code: 'HR', name: 'Harghita', lat: 46.36, lon: 25.8 },
      { code: 'HD', name: 'Hunedoara', lat: 45.88, lon: 22.9 },
      { code: 'IL', name: 'Ialomița', lat: 44.56, lon: 27.36 },
      { code: 'IS', name: 'Iași', lat: 47.16, lon: 27.59 },
      { code: 'IF', name: 'Ilfov', lat: 44.62, lon: 26.3 },
      { code: 'MM', name: 'Maramureș', lat: 47.66, lon: 23.58 },
      { code: 'MH', name: 'Mehedinți', lat: 44.63, lon: 22.66 },
      { code: 'MS', name: 'Mureș', lat: 46.54, lon: 24.56 },
      { code: 'NT', name: 'Neamț', lat: 46.93, lon: 26.37 },
      { code: 'OT', name: 'Olt', lat: 44.43, lon: 24.37 },
      { code: 'PH', name: 'Prahova', lat: 44.94, lon: 26.02 },
      { code: 'SM', name: 'Satu Mare', lat: 47.79, lon: 22.89 },
      { code: 'SJ', name: 'Sălaj', lat: 47.19, lon: 23.06 },
      { code: 'SB', name: 'Sibiu', lat: 45.79, lon: 24.15 },
      { code: 'SV', name: 'Suceava', lat: 47.65, lon: 26.26 },
      { code: 'TR', name: 'Teleorman', lat: 43.97, lon: 25.33 },
      { code: 'TM', name: 'Timiș', lat: 45.75, lon: 21.23 },
      { code: 'TL', name: 'Tulcea', lat: 45.18, lon: 28.8 },
      { code: 'VS', name: 'Vaslui', lat: 46.64, lon: 27.73 },
      { code: 'VL', name: 'Vâlcea', lat: 45.1, lon: 24.37 },
      { code: 'VN', name: 'Vrancea', lat: 45.7, lon: 27.18 },
    ],
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG;
  else root.JURIU_CONFIG = CONFIG;
})(typeof self !== 'undefined' ? self : this);
