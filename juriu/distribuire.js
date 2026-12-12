'use strict';
/*
 * Unde ajunge TikTok-ul unui jurat, calculat pe populația virtuală HIT-LAB (10.000 de oameni).
 *
 * Datele vin din date/populatie.json, exportat cu tools/export_populatie.py din codul lui Doby
 * (backend/sim/population.py + network.py, seed 42), fără să-l modifice:
 *   - județul, vârsta și poziția fiecărui om: populația oficială pe județe (Eurostat / recensământ);
 *   - cine are cont de TikTok: platform_usage.csv (sondaj, pe grupe de vârstă);
 *   - ce genuri ascultă: genre_by_age.csv (sondaj, pe grupe de vârstă);
 *   - prietenii: rețeaua lui Doby (în medie 25 de prieteni, mai ales din același județ, vârstă și gusturi).
 *     Atenție: parametrii rețelei sunt ipoteze ale echipei (SOURCES_network_v2.md), nu valori măsurate.
 *
 * Nu există date măsurate despre câți oameni atinge fiecare tip de reacție, așa că nu inventăm numere.
 * Fiecare reacție trece prin filtre din datele de mai sus; cu cât reacția e mai puternică, cu atât filtrul e mai larg:
 *   repost     -> prietenii cu TikTok + prietenii acestora cu TikTok care ascultă genul piesei
 *   share      -> prietenii cu TikTok (trimis direct)
 *   comment    -> prietenii cu TikTok care ascultă genul piesei
 *   like       -> prietenii cu TikTok care ascultă genul piesei și sunt din același județ
 *   swipe, „Nu mă interesează”, save, follow -> nu ajunge la nimeni
 * Fiecare grup e inclus în cel de deasupra, deci ordinea repost > share > comment > like > swipe e garantată.
 */
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, 'date', 'populatie.json');
const ORDER = ['like', 'comment', 'share', 'repost']; // de la cel mai îngust la cel mai larg

// Genurile din formular -> codurile din API.md.
const GENRE_CODE = { Pop: 'pop', Dance: 'dance', Rock: 'rock', Trap: 'trap', Manele: 'manele', 'Populară': 'populara', Other: 'other' };
// Grupele de vârstă din formular -> vârstele populației (populația lui Doby are 16–64 de ani).
const AGE_RANGE = { u16: [16, 17], '16-18': [16, 18], '19-24': [19, 24], '25-34': [25, 34], '35-44': [35, 44], '45+': [45, 64] };

let pop = null;
function load() {
  if (pop) return pop;
  const d = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  d.tiktokBit = 1 << d.platforms.indexOf('tiktok');
  d.genreBit = (formGenre) => {
    const i = d.genres.indexOf(GENRE_CODE[formGenre] || 'other');
    return i < 0 ? 0 : 1 << i;
  };
  pop = d;
  return d;
}

const bitsOf = (d, genres) => genres.reduce((b, g) => b | d.genreBit(g), 0);
const popcount = (x) => { let n = 0; while (x) { n += x & 1; x >>>= 1; } return n; };

/*
 * Omul virtual care îl reprezintă pe jurat: din același județ, cu vârsta din grupa lui,
 * cu cele mai multe genuri în comun (la egalitate, cineva cu TikTok, apoi la întâmplare).
 * Prin el, juratul primește „prietenii” din rețeaua lui Doby.
 */
function pickAgent(juror, rand = Math.random) {
  const d = load();
  const [a0, a1] = AGE_RANGE[juror.ageGroup] || [16, 64];
  const want = bitsOf(d, juror.genres || []);
  const tries = [
    (i) => d.county[i] === juror.county && d.age[i] >= a0 && d.age[i] <= a1,
    (i) => d.county[i] === juror.county,
    (i) => d.age[i] >= a0 && d.age[i] <= a1,
    () => true,
  ];
  for (const ok of tries) {
    let best = -1, bestScore = -1;
    for (let i = 0; i < d.n_agents; i++) {
      if (!ok(i)) continue;
      const s = popcount(d.genre_bits[i] & want) * 10 + ((d.platform_bits[i] & d.tiktokBit) ? 1 : 0) + rand();
      if (s > bestScore) { bestScore = s; best = i; }
    }
    if (best >= 0) return best;
  }
  return 0;
}

/*
 * Unde ajunge reacția cea mai puternică a juratului (agentul `a`) la o piesă de genul `trackGenre`.
 * Întoarce muchiile [de_la, la] — prima treaptă pornește din `a`, a doua (doar la repost) din prietenii lui.
 */
function spreadFrom(a, strongest, trackGenre) {
  const d = load();
  if (!strongest) return [];
  const tik = (i) => (d.platform_bits[i] & d.tiktokBit) !== 0;
  const g = d.genreBit(trackGenre);
  const likes = (i) => (d.genre_bits[i] & g) !== 0;
  const F1 = d.friends[a].filter(tik);
  let first;
  if (strongest === 'like') first = F1.filter((f) => likes(f) && d.county[f] === d.county[a]);
  else if (strongest === 'comment') first = F1.filter(likes);
  else first = F1;
  const edges = first.map((f) => [a, f]);
  if (strongest === 'repost') {
    const seen = new Set([a, ...first]);
    for (const f of first) {
      for (const x of d.friends[f]) {
        if (seen.has(x) || !tik(x) || !likes(x)) continue;
        seen.add(x);
        edges.push([f, x]);
      }
    }
  }
  return edges;
}

// Cea mai puternică reacție activă din lista de reacții ale juratului.
function strongestOf(active) {
  let best = null;
  for (const k of ORDER) if (active[k]) best = k;
  return best;
}

// Pozițiile tuturor oamenilor virtuali, pentru harta de pe ecran.
function mapData() {
  const d = load();
  return { n: d.n_agents, lat: d.lat, lon: d.lon, source: d.source };
}

module.exports = { load, pickAgent, spreadFrom, strongestOf, mapData, ORDER };
