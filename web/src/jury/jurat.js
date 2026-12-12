/* Telefonul juratului (Matei): inscriere -> 3 fragmente cu 2 intrebari -> HitTok cu piesa prezentata pe scena. */
import { box, joinCrowd, loadShow, sendVote } from '../live/live.js'
import { mountHitTok } from '../hittok/hittok.js'
import '../hittok/hittok.css'
import { CONFIG as C } from './config.js'
import './jurat.css'

const STORE = 'hitlab-jurat';
// Genurile din chestionar -> codurile din API.md.
const GENRE_CODE = { Pop: 'pop', Dance: 'dance', Rock: 'rock', Trap: 'trap', Manele: 'manele', 'Populară': 'populara', Other: 'other' };
const LISTEN_BEFORE_ANSWER_MS = 2500; // cât trebuie ascultat înainte de „Următoarea piesă”
const REACTION_ICONS = { skip: '⏭', merge: '👍', love: '❤️' };
const $ = (id) => document.getElementById(id);
const state = { me: null, tracks: [], votes: {}, index: 0, heard: false }; // me: { nickname, profile, id }
let live = null; // legatura cu serverul, din live.js

// Trei piese diferite, din genuri diferite; la fiecare 8 jurati, fiecare piesa e ascultata de exact 3 ori.
const tracksFor = (id) => [0, 3, 6].map((k) => C.TRACKS[(id - 1 + k) % C.TRACKS.length]);

// ---------- utilitare ----------
const saveLocal = () => box.setItem(STORE, JSON.stringify({ me: state.me, votes: state.votes }));
function show(step) {
  for (const s of ['step-form', 'step-listen', 'step-done', 'step-thanks']) $(s).hidden = s !== step;
  window.scrollTo(0, 0);
}

// Un „chip” = checkbox sau radio stilizat ca buton rotunjit.
function chip(type, name, value, text, cls = 'chip', icon) {
  const label = document.createElement('label');
  label.className = cls;
  const input = document.createElement('input');
  input.type = type; input.name = name; input.value = value;
  const span = document.createElement('span');
  if (icon) { const b = document.createElement('b'); b.textContent = icon; span.append(b); }
  span.append(text);
  label.append(input, span);
  return label;
}
const checkedValue = (group) => (group.querySelector('input:checked') || {}).value || '';

// ---------- pasul 1: înscrierea ----------
function buildForm() {
  $('brand-name').textContent = C.EVENT_NAME;
  const group = $('age-group');
  for (const g of C.AGE_GROUPS) group.add(new Option(g.label, g.id));
  group.addEventListener('change', () => {
    const g = C.AGE_GROUPS.find((x) => x.id === group.value);
    $('parental-wrap').hidden = !(g && g.parental);
  });

  const county = $('county');
  for (const c of [...C.COUNTIES].sort((a, b) => a.name.localeCompare(b.name, 'ro'))) county.add(new Option(c.name, c.code));

  const genres = $('genres');
  for (const g of C.GENRES) genres.append(chip('checkbox', 'genres', g, g));

  $('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('form-error');
    err.textContent = '';
    const body = {
      nickname: $('nickname').value.trim(),
      ageGroup: group.value,
      county: county.value,
      genres: [...genres.querySelectorAll('input:checked')].map((i) => i.value),
      consent: $('consent').checked,
      parentalConsent: $('parental').checked,
    };
    // Verificări rapide pe telefon; serverul le verifică oricum din nou.
    const g = C.AGE_GROUPS.find((x) => x.id === body.ageGroup);
    if (body.nickname.length < 2) return (err.textContent = 'Alege o poreclă (minim 2 caractere).');
    if (!g) return (err.textContent = 'Alege grupa de vârstă.');
    if (!body.county) return (err.textContent = 'Alege județul.');
    if (!body.genres.length) return (err.textContent = 'Alege cel puțin un gen muzical.');
    if (!body.consent) return (err.textContent = 'Bifează acordul ca să participi.');
    if (g.parental && !body.parentalConsent) return (err.textContent = 'Sub 16 ani ai nevoie de acordul unui părinte.');

    $('submit').disabled = true;
    try {
      await enter(body.nickname, {
        age_group: body.ageGroup, county: body.county, genres: body.genres.map((x) => GENRE_CODE[x]), consent: true, parental_consent: body.parentalConsent,
      });
      startListening();
    } catch (ex) {
      err.textContent = ex.message;
    } finally {
      $('submit').disabled = false;
    }
  });
}

// ---------- pasul 2: melodiile ----------
function buildQuestions() {
  const guess = $('guess');
  for (const g of C.GUESS_GENRES) guess.append(chip('radio', 'guess', g, g));
  const reactions = $('reactions');
  for (const r of C.REACTIONS) reactions.append(chip('radio', 'reaction', r.id, r.label, 'reaction', REACTION_ICONS[r.id]));
  guess.addEventListener('change', updateNext);
  reactions.addEventListener('change', updateNext);
  $('next').addEventListener('click', submitAnswer);
}

function updateNext() {
  const answered = checkedValue($('guess')) && checkedValue($('reactions'));
  $('next').disabled = !(answered && state.heard);
  $('next-hint').textContent = !state.heard
    ? 'Ascultă melodia, apoi răspunde la ambele întrebări.'
    : answered ? '' : 'Răspunde la ambele întrebări.';
}

function startListening() {
  state.index = state.tracks.findIndex((t) => !state.votes[t.id]);
  if (state.index === -1) return finish();
  show('step-listen');
  renderTrack();
}

function renderTrack() {
  const t = state.tracks[state.index];
  const last = state.index === state.tracks.length - 1;
  state.heard = false;
  $('listen-title').textContent = `Piesa ${state.index + 1} din ${state.tracks.length}`;
  $('track-name').textContent = C.SHOW_TRACK_TITLES ? `${t.title} · ${t.artist}` : '';
  $('listen-error').textContent = '';
  $('play-label').textContent = '▶ Ascultă';
  $('play').style.setProperty('--p', 0);
  $('next').textContent = last ? 'Trimite răspunsurile' : 'Următoarea piesă';
  for (const i of document.querySelectorAll('#guess input, #reactions input')) i.checked = false;
  $('dots').replaceChildren(...state.tracks.map((tr, i) => {
    const d = document.createElement('i');
    if (state.votes[tr.id]) d.className = 'done'; else if (i === state.index) d.className = 'now';
    return d;
  }));
  updateNext();
}

function markHeard() {
  if (state.heard) return;
  state.heard = true;
  updateNext();
}

const audio = new Audio();
audio.preload = 'auto';
let player = null; // { stop() }

function stopPlayer() {
  if (player) { player.stop(); player = null; }
}

function playCurrent() {
  if (player) { stopPlayer(); $('play-label').textContent = '▶ Ascultă'; return; }
  const index = state.index;
  const t = state.tracks[index];
  const durationMs = t.duration * 1000;
  let started = 0, raf = 0, demoStop = null, timer = 0, done = false;

  const tick = () => {
    const elapsed = performance.now() - started;
    $('play').style.setProperty('--p', Math.min(1, elapsed / durationMs));
    if (elapsed > LISTEN_BEFORE_ANSWER_MS) markHeard();
    raf = requestAnimationFrame(tick);
  };
  const begin = () => {
    if (started) return;
    started = performance.now();
    raf = requestAnimationFrame(tick);
    timer = setTimeout(() => { finishPlay(); $('play-label').textContent = '↻ Din nou'; markHeard(); }, durationMs);
  };
  const finishPlay = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf); clearTimeout(timer);
    audio.pause();
    audio.onplaying = audio.onerror = null;
    if (demoStop) demoStop();
    if (player === handle) player = null;
  };
  const fallbackToDemo = () => {
    if (done || demoStop) return;
    audio.pause();
    audio.onplaying = audio.onerror = null;
    demoStop = playDemo(index, t.duration);
    $('track-name').textContent = '(melodie demo — fișierul audio lipsește)';
    begin();
  };
  const handle = { stop: finishPlay };
  player = handle;
  $('play-label').textContent = '■ Stop';

  audio.onplaying = begin;
  audio.onerror = fallbackToDemo;
  audio.src = `/${t.src}#t=${t.start || 0}`;
  audio.play().catch(fallbackToDemo);
}

// Melodie sintetizată, folosită doar când lipsește fișierul audio (ca să poți testa fără mp3-uri).
let actx = null;
function playDemo(index, seconds) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    actx.resume();
  } catch { return () => {}; }
  const out = actx.createGain();
  out.gain.value = 0.12;
  out.connect(actx.destination);
  const scales = [[0, 4, 7, 11, 12, 7, 4, 2], [0, 3, 7, 10, 12, 10, 7, 3], [0, 5, 7, 9, 12, 9, 7, 5], [0, 2, 4, 7, 9, 7, 4, 2]];
  const bases = [220, 196, 246.94, 174.61];
  const scale = scales[index % 4], base = bases[index % 4], step = 0.25, t0 = actx.currentTime + 0.05;
  for (let i = 0; i < seconds / step; i++) {
    const o = actx.createOscillator(), g = actx.createGain(), t = t0 + i * step;
    o.type = i % 2 ? 'triangle' : 'sine';
    o.frequency.value = base * Math.pow(2, scale[i % scale.length] / 12);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(1, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + step * 0.95);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + step);
  }
  return () => out.disconnect();
}

async function submitAnswer() {
  const t = state.tracks[state.index];
  const guess = checkedValue($('guess'));
  const vote = checkedValue($('reactions'));
  if (!guess || !vote) return updateNext();
  $('next').disabled = true;
  stopPlayer();
  try {
    await sendVote({ token: live.token, fragment: t.id, vote, guess });
    state.votes[t.id] = vote;
    saveLocal();
    startListening();
  } catch (ex) {
    $('listen-error').textContent = ex.message;
    updateNext();
  }
}

// ---------- pasul 3: HitTok cu piesa prezentata pe scena ----------
const WHAT_IT_DOES = {
  repost: 'Repost: clipul ajunge la oameni cu aceleași gusturi, din alte județe.',
  share: 'Trimis: clipul ajunge la prietenii tăi.',
  comment: 'Comentariul tău s-a numărat.',
  like: 'Like-ul tău s-a numărat.',
  skip: 'Swipe: clipul nu merge mai departe.',
  dislike: '„Nu mă interesează”: clipul nu merge mai departe.',
};
let tok = null, song = null, loading = false, ready = false; // song: piesa de pe scena, gata de redat
const seenKey = () => `${STORE}-gata-${song.analysis.song_id}`;

// Prezentatorul a ales o piesa. Clipurile apar doar dupa cele 3 fragmente.
async function loadSong() {
  if (loading) return;
  loading = true;
  try {
    const next = await loadShow();
    if (song?.analysis.song_id !== next.analysis.song_id) { song = next; closeHitTok(); }
    if (ready) openSong();
  } catch { setTimeout(loadSong, 3000); } // netul din sala pica
  loading = false;
}

function finish() {
  ready = true;
  $('done-name').textContent = state.me.nickname;
  show('step-done');
  if (song) openSong();
}

function closeHitTok() {
  tok?.destroy();
  tok = null;
}

function openSong() {
  if (tok) return;
  if (box.getItem(seenKey())) return showThanks();
  show('step-done');
  $('tok-wait').hidden = true;
  $('tok-box').hidden = false;
  $('tok-note').textContent = 'Fiecare reacție a ta se vede pe harta de pe ecran.';
  const swiped = new Set();
  tok = mountHitTok($('tok-box'), {
    ...song, me: state.me.nickname,
    onAction: (e) => { live.onAction(e); if (WHAT_IT_DOES[e.action]) $('tok-note').textContent = WHAT_IT_DOES[e.action]; },
    onSwipe: ({ from, step }) => {
      if (step < 0) return;
      swiped.add(from);
      if (swiped.size >= 3) { box.setItem(seenKey(), '1'); setTimeout(showThanks, 500); }
    },
  });
}

// Dupa ce a trecut de toate cele 3 clipuri. Daca vine alta piesa pe scena, HitTok apare din nou.
function showThanks() {
  closeHitTok();
  show('step-thanks');
  const n = live.reached, de = n % 100 >= 20 || (n >= 100 && n % 100 === 0) ? 'de ' : '';
  $('thanks-reach').textContent = n
    ? `Ai dus piesa la ${n} ${de}${n === 1 ? 'om' : 'oameni'} din România virtuală.`
    : 'Reacțiile tale sunt pe ecranul mare.';
}

// ---------- pornire ----------
async function enter(nickname, profile) {
  live = await joinCrowd({
    nickname, profile, onShow: loadSong, onReset: resetLocal,
    onReach: (n) => tok?.say(`Ai dus piesa la ${n} ${n === 1 ? 'om virtual' : 'oameni virtuali'}`),
  });
  state.me = { nickname: live.nickname, asked: nickname, profile };
  state.tracks = tracksFor(live.id);
  saveLocal();
}

function resetLocal() {
  for (const key of Object.keys(box)) if (key.startsWith(STORE)) box.removeItem(key);
  live?.leave();
  location.reload();
}

async function init() {
  buildForm();
  buildQuestions();
  $('play').addEventListener('click', playCurrent);
  // Telefonul tine minte juratul; butonul asta il uita si deschide din nou formularul.
  $('rejoin').addEventListener('click', () => {
    if (confirm('Intri din nou, cu o poreclă nouă? Punctul tău de acum rămâne pe hartă.')) resetLocal();
  });
  $('again').addEventListener('click', () => { box.removeItem(seenKey()); openSong(); });

  let saved = null;
  try { saved = JSON.parse(box.getItem(STORE)); } catch { /* nimic salvat */ }
  if (!saved?.me) return show('step-form');
  state.votes = saved.votes || {};
  try {
    await enter(saved.me.asked, saved.me.profile);
    startListening();
  } catch {
    show('step-form');
  }
}

init();
