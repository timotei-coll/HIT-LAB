'use strict';
/*
 * Serverul juriului HIT-LAB. Fără dependențe: merge cu `node server.js` (Node 18+).
 *
 * Fluxul juratului: scanează QR -> înscriere -> 3 fragmente (gen ghicit + Skip/Merge/O iubesc)
 * -> HitTok cu piesa prezentată pe scenă -> fiecare reacție (repost, share, comentariu, like, swipe)
 * se vede pe harta de pe ecran, pe populația virtuală HIT-LAB (vezi distribuire.js).
 *
 *   GET  /                        -> ecranul mare (QR + hartă + scor)
 *   GET  /jurat.html              -> pagina de pe telefonul juratului
 *   GET  /api/info                -> link-ul pus în QR
 *   GET  /api/jurors              -> jurații de pe hartă + piesa prezentată + distribuirea ei
 *   GET  /api/events              -> evenimente live (SSE): juror, present, spread, stats, reset
 *   GET  /api/population          -> pozițiile celor 10.000 de oameni virtuali, pentru hartă
 *   GET  /api/spread?trackId=     -> unde a ajuns TikTok-ul piesei (implicit piesa prezentată)
 *   GET  /api/tiktok              -> statisticile pieselor (vizualizări, aprecieri, distribuiri, ajuns la)
 *   POST /api/jurors              -> înscriere jurat
 *   GET  /api/jurors/:id          -> starea juratului (cu token)
 *   POST /api/jurors/:id/votes    -> răspuns la un fragment: genul ghicit + skip | merge | love
 *   POST /api/jurors/:id/tiktok   -> o reacție în HitTok, la piesa prezentată
 *   POST /api/present             -> alege piesa prezentată (admin)
 *   POST /api/reset-spread        -> șterge reacțiile HitTok la piesa prezentată (admin)
 *   POST /api/reset               -> șterge toți jurații (admin)
 *
 * Variabile de mediu: PORT (implicit 3000), PUBLIC_URL (adresa publică), ADMIN_KEY (cheia pentru butoanele de admin).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const CONFIG = require('./public/config.js');
const SPREAD = require('./distribuire.js');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
const ADMIN_KEY = process.env.ADMIN_KEY || '';
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'jurati.json');
// Conturul județelor (Matei, data/real/romania_counties.geojson din repo).
const GEOJSON = path.join(__dirname, '..', 'data', 'real', 'romania_counties.geojson');
const VOTES = CONFIG.REACTIONS.map((r) => r.id);

// Punctele HitTok, exact ca în hittok.js (propunerea lui Timotei, nu date reale). Serverul le recalculează singur.
const CLIPS = ['dance', 'story', 'joke'];
const ACTIONS = ['like', 'unlike', 'save', 'unsave', 'repost', 'unrepost', 'share', 'unshare', 'comment', 'skip', 'dislike', 'follow', 'unfollow'];
const emptyClip = () => ({ like: false, save: false, repost: false, share: 0, comment: 0, skip: false, dislike: false });
const clipPoints = (c) => (c.like ? 1 : 0) + (c.save ? 1 : 0) + (c.repost ? 3 : 0) + c.share * 3 + c.comment + (c.skip ? -2 : 0) + (c.dislike ? -3 : 0);

// ---------- date ----------
let jurors = [];
let presented = null; // id-ul piesei prezentate pe scenă
try {
  const saved = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  jurors = Array.isArray(saved.jurors) ? saved.jurors.filter((j) => Array.isArray(j.tracks)) : [];
  presented = saved.presented || null;
} catch { /* prima pornire */ }
// Jurații dinainte de HitTok primesc acum omul virtual care îi reprezintă.
for (const j of jurors) {
  if (!Number.isInteger(j.agentId)) j.agentId = SPREAD.pickAgent(j);
  j.tiktok = j.tiktok || {};
}

function save() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify({ jurors, presented }, null, 2));
}

const countyByCode = new Map(CONFIG.COUNTIES.map((c) => [c.code, c]));
const trackById = new Map(CONFIG.TRACKS.map((t) => [t.id, t]));
const isComplete = (j) => j.tracks.every((id) => j.votes[id]);
const publicJuror = (j) => ({
  id: j.id, nickname: j.nickname, ageGroup: j.ageGroup, county: j.county, tracks: j.tracks, agentId: j.agentId,
  genres: j.genres, votes: j.votes, guesses: j.guesses || {}, completedAt: j.completedAt,
});
const publicTrack = (t) => t && ({ id: t.id, title: t.title, artist: t.artist, genre: t.genre, mood: t.mood, src: t.src, duration: t.duration, hitScore: t.hitScore ?? null });

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) { const k = crypto.randomInt(i + 1); [arr[i], arr[k]] = [arr[k], arr[i]]; }
  return arr;
}

/*
 * Alege piesele unui jurat nou: niciodată aceeași piesă de două ori, echilibrat între jurați,
 * cât mai variat ca gen și ca perechi de piese; la egalitate decide hazardul.
 */
function assignTracks() {
  const k = Math.min(CONFIG.TRACKS_PER_JUROR || 3, CONFIG.TRACKS.length);
  const usage = new Map(CONFIG.TRACKS.map((t) => [t.id, 0]));
  const pairs = new Map();
  const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  for (const j of jurors) {
    j.tracks.forEach((a, i) => {
      usage.set(a, (usage.get(a) || 0) + 1);
      for (const b of j.tracks.slice(i + 1)) pairs.set(pairKey(a, b), (pairs.get(pairKey(a, b)) || 0) + 1);
    });
  }
  const chosen = [];
  while (chosen.length < k) {
    let best = null, bestScore = Infinity;
    for (const t of CONFIG.TRACKS) {
      if (chosen.includes(t.id)) continue;
      let score = usage.get(t.id) * 10 + crypto.randomInt(1000) / 1000;
      for (const c of chosen) {
        if (trackById.get(c).genre === t.genre) score += 6;
        score += (pairs.get(pairKey(c, t.id)) || 0) * 2;
      }
      if (score < bestScore) { bestScore = score; best = t.id; }
    }
    chosen.push(best);
  }
  return shuffle(chosen);
}

// ---------- HitTok: reacții și distribuire ----------
// Ce reacții sunt active acum la un jurat, pe toate cele 3 clipuri ale piesei.
function activeOf(rec) {
  const a = { like: false, comment: false, share: false, repost: false };
  const counts = { like: 0, comment: 0, share: 0, repost: 0, save: 0, skip: 0, dislike: 0 };
  for (const c of Object.values(rec.clips)) {
    if (c.like) { a.like = true; counts.like++; }
    if (c.comment) { a.comment = true; counts.comment += c.comment; }
    if (c.share) { a.share = true; counts.share += c.share; }
    if (c.repost) { a.repost = true; counts.repost++; }
    if (c.save) counts.save++;
    if (c.skip) counts.skip++;
    if (c.dislike) counts.dislike++;
  }
  return { active: a, counts };
}

/*
 * Unde a ajuns TikTok-ul unei piese, adunat de la toți jurații.
 * Săgeata: formula lui Timotei, rotate(-65 * tanh(puncte / 6)) grade, aplicată mediei punctelor pe jurat
 * (cu suma, săgeata s-ar bloca sus de la câțiva jurați). Nu schimbă Hit Score-ul.
 */
function computeSpread(trackId) {
  const track = trackById.get(trackId);
  if (!track) return null;
  const reached = new Set();
  const edges = [];
  const people = [];
  const totals = { like: 0, comment: 0, share: 0, repost: 0, save: 0, skip: 0, dislike: 0 };
  let pointSum = 0;
  const anchors = new Set(jurors.map((j) => j.agentId));
  for (const j of jurors) {
    const rec = j.tiktok && j.tiktok[trackId];
    if (!rec) continue;
    const { active, counts } = activeOf(rec);
    for (const k in totals) totals[k] += counts[k];
    const strongest = SPREAD.strongestOf(active);
    const mine = SPREAD.spreadFrom(j.agentId, strongest, track.genre);
    let reach = 0;
    for (const [from, to] of mine) {
      if (anchors.has(to)) continue; // jurații înșiși nu se numără
      reach++;
      if (reached.has(to)) continue;
      reached.add(to);
      edges.push([from, to]);
    }
    pointSum += rec.points;
    people.push({ id: j.id, nickname: j.nickname, agentId: j.agentId, strongest, reach, points: rec.points });
  }
  const mean = people.length ? pointSum / people.length : 0;
  return {
    trackId, title: track.title, artist: track.artist, genre: track.genre, hitScore: track.hitScore ?? null,
    reached: reached.size, edges, jurors: people, totals,
    points: { total: pointSum, mean: Math.round(mean * 100) / 100, jurors: people.length },
    arrowDeg: Math.round(-65 * Math.tanh(mean / 6) * 10) / 10,
    updatedAt: Date.now(),
  };
}

// ---------- statistici pentru TikTok-ul virtual ----------
function trackStats() {
  const count = (arr, key) => arr.reduce((acc, x) => { const k = key(x); acc[k] = (acc[k] || 0) + 1; return acc; }, {});
  const tracks = CONFIG.TRACKS.map((t) => {
    const heard = jurors.filter((j) => j.votes[t.id]);
    const reactions = { love: 0, merge: 0, skip: 0, ...count(heard, (j) => j.votes[t.id]) };
    const right = heard.filter((j) => j.guesses && j.guesses[t.id] === t.genre).length;
    const s = computeSpread(t.id);
    return {
      id: t.id, title: t.title, artist: t.artist, genre: t.genre, mood: t.mood, audio: t.src, hitScore: t.hitScore ?? null,
      fragment: {
        views: heard.length, reactions,
        skipRate: heard.length ? Math.round((reactions.skip / heard.length) * 100) : 0,
        genreGuesses: count(heard.filter((j) => j.guesses && j.guesses[t.id]), (j) => j.guesses[t.id]),
        guessedGenrePercent: heard.length ? Math.round((right / heard.length) * 100) : 0,
      },
      hittok: {
        viewers: s.jurors.length,
        likes: s.totals.like, comments: s.totals.comment, shares: s.totals.share, reposts: s.totals.repost,
        saves: s.totals.save, swipes: s.totals.skip, notInterested: s.totals.dislike,
        reach: s.reached, points: s.points, arrowDeg: s.arrowDeg,
      },
      audience: { ageGroups: count(heard, (j) => j.ageGroup), counties: count(heard, (j) => j.county) },
    };
  });
  return { updatedAt: Date.now(), presented, jurors: jurors.filter((j) => j.completedAt).length, tracks };
}

// ---------- evenimente live (SSE) ----------
const clients = new Set();
function broadcast(event, data) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) res.write(msg);
}
setInterval(() => { for (const res of clients) res.write(': ping\n\n'); }, 25000).unref();

// ---------- utilitare HTTP ----------
function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 10 * 1024) { reject(Object.assign(new Error('Cerere prea mare'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch { reject(Object.assign(new Error('JSON invalid'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

// Cererea vine direct de pe calculatorul care rulează serverul (ecranul deschis pe localhost),
// nu prin tunel sau proxy (acelea adaugă antete ca cf-ray / x-forwarded-for).
function isLocalScreen(req) {
  const ip = req.socket.remoteAddress || '';
  const loopback = ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
  const host = String(req.headers.host || '').split(':')[0];
  const proxied = req.headers['cf-ray'] || req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'];
  return loopback && !proxied && (host === 'localhost' || host === '127.0.0.1');
}

function isAdmin(req) {
  if (!ADMIN_KEY || isLocalScreen(req)) return true;
  const given = Buffer.from(String(req.headers['x-admin-key'] || ''));
  const want = Buffer.from(ADMIN_KEY);
  return given.length === want.length && crypto.timingSafeEqual(given, want);
}

function lanAddress() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) return a.address;
  }
  return 'localhost';
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.geojson': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.ico': 'image/x-icon',
};

function sendFile(req, res, file) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Nu există'); return; }
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    // Suport Range, pentru audio pe telefoane.
    const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
    if (range) {
      const start = range[1] ? Number(range[1]) : 0;
      const end = range[2] ? Math.min(Number(range[2]), st.size - 1) : st.size - 1;
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
      fs.createReadStream(file, { start, end }).pipe(res);
      return;
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes' });
    fs.createReadStream(file).pipe(res);
  });
}

function serveStatic(req, res, pathname) {
  if (pathname === '/') pathname = '/ecran.html';
  if (pathname === '/geo/romania.geojson') return sendFile(req, res, GEOJSON);
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { res.writeHead(400); res.end(); return; }
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); res.end(); return; }
  sendFile(req, res, file);
}

// ---------- validare ----------
function validateRegistration(b) {
  const nickname = String(b.nickname || '').trim().replace(/\s+/g, ' ');
  if (nickname.length < 2 || nickname.length > 20) return { error: 'Porecla trebuie să aibă între 2 și 20 de caractere.' };
  if (!/^[\p{L}\p{N} ._\-]+$/u.test(nickname)) return { error: 'Porecla poate avea doar litere, cifre, spații, punct, liniuță.' };
  if (jurors.some((j) => j.nickname.toLowerCase() === nickname.toLowerCase())) return { error: 'Porecla e deja luată. Alege alta.' };

  const group = CONFIG.AGE_GROUPS.find((g) => g.id === b.ageGroup);
  if (!group) return { error: 'Alege grupa de vârstă.' };

  const county = String(b.county || '');
  if (!countyByCode.has(county)) return { error: 'Alege județul.' };

  const genres = Array.isArray(b.genres) ? [...new Set(b.genres.filter((g) => CONFIG.GENRES.includes(g)))] : [];
  if (genres.length < 1) return { error: 'Alege cel puțin un gen muzical.' };

  if (b.consent !== true) return { error: 'Trebuie să bifezi acordul ca să participi.' };
  if (group.parental && b.parentalConsent !== true) return { error: 'Sub 16 ani ai nevoie de acordul unui părinte.' };

  return { value: { nickname, ageGroup: group.id, county, genres } };
}

// O reacție HitTok schimbă starea clipului; punctele se recalculează pe server, nu se iau de la telefon.
function applyAction(j, trackId, clip, action) {
  const rec = (j.tiktok[trackId] = j.tiktok[trackId] || { clips: {}, points: 0, firstAt: Date.now() });
  const c = (rec.clips[clip] = rec.clips[clip] || emptyClip());
  switch (action) {
    case 'like': c.like = true; break;
    case 'unlike': c.like = false; break;
    case 'save': c.save = true; break;
    case 'unsave': c.save = false; break;
    case 'repost': c.repost = true; break;
    case 'unrepost': c.repost = false; break;
    case 'share': c.share = Math.min(c.share + 1, 6); break; // 6 = câți prieteni arată HitTok
    case 'unshare': c.share = Math.max(c.share - 1, 0); break;
    case 'comment': c.comment = Math.min(c.comment + 1, 10); break;
    case 'skip': c.skip = true; break;
    case 'dislike': c.dislike = true; break;
    default: break; // follow / unfollow: nu contează
  }
  rec.points = Object.values(rec.clips).reduce((s, x) => s + clipPoints(x), 0);
  rec.updatedAt = Date.now();
}

// ---------- API ----------
let populationJson = null;
let spreadTimer = 0;
// Mai multe reacții într-o secundă -> un singur eveniment „spread”.
function announceSpread() {
  if (spreadTimer) return;
  spreadTimer = setTimeout(() => {
    spreadTimer = 0;
    if (presented) broadcast('spread', computeSpread(presented));
    broadcast('stats', trackStats());
  }, 400);
}

async function api(req, res, url) {
  const p = url.pathname;
  const m = /^\/api\/jurors\/([\w-]+)(\/votes|\/tiktok)?$/.exec(p);

  if (req.method === 'GET' && p === '/api/info') {
    const base = PUBLIC_URL || `http://${lanAddress()}:${PORT}`;
    return sendJson(res, 200, { joinUrl: `${base}/jurat.html`, eventName: CONFIG.EVENT_NAME, adminRequired: !!ADMIN_KEY });
  }

  if (req.method === 'GET' && p === '/api/tiktok') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    return sendJson(res, 200, trackStats());
  }

  if (req.method === 'GET' && p === '/api/population') {
    populationJson = populationJson || JSON.stringify(SPREAD.mapData());
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
    return res.end(populationJson);
  }

  if (req.method === 'GET' && p === '/api/spread') {
    const id = url.searchParams.get('trackId') || presented;
    const s = id && computeSpread(id);
    if (!s) return sendJson(res, 404, { error: 'Nicio piesă prezentată.' });
    return sendJson(res, 200, s);
  }

  if (req.method === 'GET' && p === '/api/jurors') {
    return sendJson(res, 200, {
      jurors: jurors.filter((j) => j.completedAt).map(publicJuror),
      presented: publicTrack(trackById.get(presented)) || null,
      spread: presented ? computeSpread(presented) : null,
    });
  }

  if (req.method === 'GET' && p === '/api/events') {
    // no-transform: altfel proxy-urile (ex. Cloudflare) comprimă și țin evenimentele în buffer.
    res.writeHead(200, {
      'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform',
      'Content-Encoding': 'identity', Connection: 'keep-alive', 'X-Accel-Buffering': 'no',
    });
    res.write(`: ${' '.repeat(2048)}\nretry: 3000\n\n`);
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }

  if (req.method === 'POST' && p === '/api/jurors') {
    const v = validateRegistration(await readBody(req));
    if (v.error) return sendJson(res, 400, { error: v.error });
    const j = {
      id: crypto.randomUUID().slice(0, 8), token: crypto.randomBytes(16).toString('hex'),
      ...v.value, tracks: assignTracks(), votes: {}, guesses: {}, tiktok: {},
      consentAt: new Date().toISOString(), createdAt: new Date().toISOString(), completedAt: null,
    };
    j.agentId = SPREAD.pickAgent(j);
    jurors.push(j);
    save();
    return sendJson(res, 201, { id: j.id, token: j.token, nickname: j.nickname, tracks: j.tracks });
  }

  if (m) {
    const j = jurors.find((x) => x.id === m[1]);
    if (req.method === 'GET' && !m[2]) {
      if (!j || url.searchParams.get('token') !== j.token) return sendJson(res, 404, { error: 'Jurat negăsit.' });
      const mine = presented && j.tiktok[presented];
      const me = mine ? computeSpread(presented).jurors.find((p) => p.id === j.id) : null;
      return sendJson(res, 200, {
        juror: publicJuror(j), presented: publicTrack(trackById.get(presented)) || null,
        myPoints: mine ? mine.points : 0, myReach: me ? me.reach : 0,
      });
    }
    if (req.method === 'POST' && m[2] === '/votes') {
      const b = await readBody(req);
      if (!j || b.token !== j.token) return sendJson(res, 404, { error: 'Jurat negăsit.' });
      if (!j.tracks.includes(b.trackId)) return sendJson(res, 400, { error: 'Piesa asta nu ți-a fost dată.' });
      if (!VOTES.includes(b.vote)) return sendJson(res, 400, { error: 'Alege cum ți se pare melodia.' });
      if (!CONFIG.GUESS_GENRES.includes(b.guess)) return sendJson(res, 400, { error: 'Alege ce gen crezi că este.' });
      j.votes[b.trackId] = b.vote;
      j.guesses = j.guesses || {};
      j.guesses[b.trackId] = b.guess;
      if (!j.completedAt && isComplete(j)) {
        j.completedAt = new Date().toISOString();
        broadcast('juror', publicJuror(j));
      }
      save();
      broadcast('stats', trackStats());
      return sendJson(res, 200, { complete: !!j.completedAt });
    }
    if (req.method === 'POST' && m[2] === '/tiktok') {
      const b = await readBody(req);
      if (!j || b.token !== j.token) return sendJson(res, 404, { error: 'Jurat negăsit.' });
      if (!j.completedAt) return sendJson(res, 400, { error: 'Termină întâi cele 3 piese.' });
      if (!presented || b.trackId !== presented) return sendJson(res, 409, { error: 'Piesa s-a schimbat pe ecran.', presented });
      if (!CLIPS.includes(b.clip)) return sendJson(res, 400, { error: 'Clip necunoscut.' });
      if (!ACTIONS.includes(b.action)) return sendJson(res, 400, { error: 'Reacție necunoscută.' });
      applyAction(j, presented, b.clip, b.action);
      save();
      announceSpread();
      return sendJson(res, 200, { points: j.tiktok[presented].points });
    }
  }

  if (req.method === 'POST' && p === '/api/present') {
    if (!isAdmin(req)) return sendJson(res, 403, { error: 'Cheie de admin greșită.' });
    const b = await readBody(req);
    if (b.trackId !== null && !trackById.has(b.trackId)) return sendJson(res, 400, { error: 'Piesă necunoscută.' });
    presented = b.trackId;
    save();
    broadcast('present', { track: publicTrack(trackById.get(presented)) || null, spread: presented ? computeSpread(presented) : null });
    return sendJson(res, 200, { presented });
  }

  if (req.method === 'POST' && p === '/api/reset-spread') {
    if (!isAdmin(req)) return sendJson(res, 403, { error: 'Cheie de admin greșită.' });
    if (presented) for (const j of jurors) delete j.tiktok[presented];
    save();
    broadcast('present', { track: publicTrack(trackById.get(presented)) || null, spread: presented ? computeSpread(presented) : null, cleared: true });
    broadcast('stats', trackStats());
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === 'POST' && p === '/api/reset') {
    if (!isAdmin(req)) return sendJson(res, 403, { error: 'Cheie de admin greșită.' });
    jurors = [];
    save();
    broadcast('reset', {});
    return sendJson(res, 200, { ok: true });
  }

  return sendJson(res, 404, { error: 'Rută necunoscută.' });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    return serveStatic(req, res, url.pathname);
  } catch (e) {
    if (!e.status) console.error(e);
    if (!res.headersSent) sendJson(res, e.status || 500, { error: e.status ? e.message : 'Eroare internă.' });
  }
});

server.listen(PORT, () => {
  const base = PUBLIC_URL || `http://${lanAddress()}:${PORT}`;
  const d = SPREAD.load();
  console.log('Juriul HIT-LAB a pornit.');
  console.log(`  Ecranul mare:  http://localhost:${PORT}/`);
  console.log(`  Link în QR:    ${base}/jurat.html`);
  console.log(`  Populație:     ${d.n_agents} oameni virtuali, ${d.friends.reduce((s, f) => s + f.length, 0)} legături de prietenie`);
  if (!fs.existsSync(GEOJSON)) console.log('  (Lipsește data/real/romania_counties.geojson: harta folosește un contur aproximativ.)');
  if (!ADMIN_KEY) console.log('  (Fără ADMIN_KEY: oricine poate schimba piesa prezentată. Setează ADMIN_KEY la eveniment.)');
});
