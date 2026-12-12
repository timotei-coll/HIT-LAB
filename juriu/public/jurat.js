/* Telefonul juratului (HIT-LAB): înscriere -> 3 melodii cu 2 întrebări -> HitTok cu piesa prezentată pe scenă. */
(function () {
  'use strict';
  const C = window.JURIU_CONFIG;
  const STORE = 'juriu-qr';
  const LISTEN_BEFORE_ANSWER_MS = 2500; // cât trebuie ascultat înainte de „Următoarea piesă”
  const REACTION_ICONS = { skip: '⏭', merge: '👍', love: '❤️' };
  const $ = (id) => document.getElementById(id);
  const state = { id: null, token: null, nickname: null, tracks: [], votes: {}, index: 0, heard: false };
  // Piesele primite de la server (id-uri) -> obiectele din config.
  const toTracks = (ids) => (ids || []).map((id) => C.TRACKS.find((t) => t.id === id)).filter(Boolean);

  // ---------- utilitare ----------
  const NO_SERVER = location.protocol === 'file:'
    ? 'Pagina e deschisă direct din fișier. Pornește serverul (node server.js) și intră pe adresa din codul QR.'
    : 'Nu mă pot conecta la server. Verifică dacă serverul e pornit și dacă telefonul e în aceeași rețea Wi-Fi.';

  async function apiCall(method, url, body) {
    let res;
    try {
      res = await fetch(url, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new Error(NO_SERVER);
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || 'Ceva n-a mers. Încearcă din nou.'), { status: res.status });
    return data;
  }
  const saveLocal = () => localStorage.setItem(STORE, JSON.stringify({ id: state.id, token: state.token, nickname: state.nickname }));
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
  const checkedValue = (box) => (box.querySelector('input:checked') || {}).value || '';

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

    const box = $('genres');
    for (const g of C.GENRES) box.append(chip('checkbox', 'genres', g, g));

    $('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = $('form-error');
      err.textContent = '';
      const body = {
        nickname: $('nickname').value.trim(),
        ageGroup: group.value,
        county: county.value,
        genres: [...box.querySelectorAll('input:checked')].map((i) => i.value),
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
        const r = await apiCall('POST', '/api/jurors', body);
        Object.assign(state, { id: r.id, token: r.token, nickname: r.nickname, tracks: toTracks(r.tracks), votes: {}, index: 0 });
        saveLocal();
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
    audio.src = `${t.src}#t=${t.start || 0}`;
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
      const r = await apiCall('POST', `/api/jurors/${state.id}/votes`, { token: state.token, trackId: t.id, vote, guess });
      state.votes[t.id] = vote;
      if (r.complete) {
        finish();
        const s = await apiCall('GET', `/api/jurors/${state.id}?token=${encodeURIComponent(state.token)}`).catch(() => null);
        return showPresented(s && s.presented);
      }
      startListening();
    } catch (ex) {
      $('listen-error').textContent = ex.message;
      updateNext();
      if (ex.status === 404) resetLocal();
    }
  }

  // ---------- pasul 3: HitTok cu piesa prezentată pe scenă ----------
  // Genurile din config -> codurile din analiza HIT-LAB (API.md).
  const GENRE_CODE = { Pop: 'pop', Dance: 'dance', Rock: 'rock', Trap: 'trap', Manele: 'manele', 'Populară': 'populara' };
  const WHAT_IT_DOES = {
    repost: 'Repost: clipul ajunge la prietenii tăi cu TikTok și la prietenii lor care ascultă genul ăsta.',
    share: 'Trimis: clipul ajunge la prietenii tăi cu TikTok.',
    comment: 'Comentariu: clipul ajunge la prietenii tăi cu TikTok care ascultă genul ăsta.',
    like: 'Like: clipul ajunge doar la câțiva prieteni din județul tău care ascultă genul ăsta.',
    skip: 'Swipe: clipul nu merge mai departe.',
    dislike: '„Nu mă interesează”: clipul nu merge mai departe.',
  };
  let pollTimer = 0;
  let tok = null, tokTrackId = null;

  function finish() {
    $('done-name').textContent = state.nickname;
    show('step-done');
    // Rezervă pentru evenimentele live: unele rețele sau proxy-uri le blochează,
    // așa că verificăm și singuri, la câteva secunde, ce piesă e pe scenă.
    if (!pollTimer) {
      pollTimer = setInterval(async () => {
        try {
          const r = await apiCall('GET', `/api/jurors/${state.id}?token=${encodeURIComponent(state.token)}`);
          showPresented(r.presented);
        } catch (ex) {
          if (ex.status === 404) resetLocal(); // jurații au fost șterși de pe ecran
        }
      }, 5000);
    }
  }

  // Analiza minimă de care are nevoie HitTok pentru un fragment de 10 secunde:
  // refrenul „lovește” la secunda 3, iar starea și genul vin din config.
  function analysisOf(t) {
    return {
      song_id: t.id, title: t.title, duration: t.duration, bpm: null, beats: [], energy: [],
      chorus: { start: Math.min(3, t.duration), end: t.duration }, genre: GENRE_CODE[t.genre] || 'other', mood: t.mood || 'happy',
    };
  }

  // Juratul a trecut cu swipe de toate cele 3 clipuri ale piesei -> pagina de mulțumire.
  // Se ține minte pe telefon, pentru fiecare piesă: dacă pe scenă vine altă piesă, HitTok apare din nou.
  const thanksKey = (trackId) => `${STORE}-gata-${state.id}-${trackId}`;
  async function showThanks(trackId) {
    localStorage.setItem(thanksKey(trackId), '1');
    if (tok) { tok.destroy(); tok = null; }
    show('step-thanks');
    $('thanks-reach').textContent = '';
    try {
      const r = await apiCall('GET', `/api/jurors/${state.id}?token=${encodeURIComponent(state.token)}`);
      const n = r.myReach || 0;
      const de = n % 100 >= 20 || (n >= 100 && n % 100 === 0) ? 'de ' : '';
      $('thanks-reach').textContent = n
        ? `Reacțiile tale au dus TikTok-ul la ${n} ${de}${n === 1 ? 'om' : 'oameni'} din România virtuală.`
        : 'Reacțiile tale sunt pe harta de pe ecran.';
    } catch { /* fără număr, doar mulțumirea */ }
  }

  function showPresented(track) {
    if (track && localStorage.getItem(thanksKey(track.id))) {
      tokTrackId = track.id;
      if ($('step-thanks').hidden) showThanks(track.id);
      return;
    }
    if (!$('step-thanks').hidden) show('step-done'); // a venit o piesă nouă pe scenă
    if (!track) {
      if (tok) { tok.destroy(); tok = null; }
      tokTrackId = null;
      $('tok-box').hidden = true; $('tok-wait').hidden = false; $('tok-note').textContent = '';
      return;
    }
    if (track.id === tokTrackId) return;
    if (!window.mountHitTok) { window.addEventListener('hittok-ready', () => showPresented(track), { once: true }); return; }
    if (tok) tok.destroy();
    tokTrackId = track.id;
    $('tok-wait').hidden = true;
    const box = $('tok-box');
    box.hidden = false;
    box.replaceChildren();
    $('tok-note').textContent = 'Fiecare reacție a ta pornește clipul pe harta de pe ecran.';
    $('tok-error').textContent = '';
    tok = window.mountHitTok(box, {
      title: track.title, artist: track.artist, analysis: analysisOf(track), audioUrl: track.src, cut: true,
      me: state.nickname, onAction: (e) => sendAction(track.id, e),
      onSwipe: (e) => {
        if (e.step <= 0) return; // doar înainte (în sus), nu înapoi
        swiped.add(e.from);
        if (swiped.size >= 3) setTimeout(() => showThanks(track.id), 500);
      },
    });
    const swiped = new Set();
  }

  async function sendAction(trackId, e) {
    if (WHAT_IT_DOES[e.action]) $('tok-note').textContent = WHAT_IT_DOES[e.action];
    try {
      await apiCall('POST', `/api/jurors/${state.id}/tiktok`, { token: state.token, trackId, clip: e.clip, action: e.action });
      $('tok-error').textContent = '';
    } catch (ex) {
      if (ex.status === 409) { tokTrackId = null; return finish(); } // piesa s-a schimbat pe ecran
      if (ex.status === 404) return resetLocal();
      $('tok-error').textContent = ex.message;
    }
  }

  // ---------- pornire ----------
  function resetLocal() {
    localStorage.removeItem(STORE);
    location.reload();
  }

  function listenEvents() {
    if (location.protocol === 'file:') { $('form-error').textContent = NO_SERVER; return; }
    const es = new EventSource('/api/events');
    es.addEventListener('present', (e) => { if (!$('step-done').hidden) showPresented(JSON.parse(e.data).track); });
    es.addEventListener('reset', () => { if (state.id) resetLocal(); });
  }

  async function init() {
    if (location.protocol !== 'file:') $('not-running').hidden = true;
    buildForm();
    buildQuestions();
    $('play').addEventListener('click', playCurrent);
    // Telefonul ține minte juratul; butonul ăsta îl uită și deschide din nou formularul.
    $('rejoin').addEventListener('click', () => {
      if (confirm('Intri din nou, cu o poreclă nouă? Punctul tău de acum rămâne pe hartă.')) resetLocal();
    });
    listenEvents();

    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORE)); } catch { /* nimic salvat */ }
    if (!saved || !saved.id) return show('step-form');
    try {
      const r = await apiCall('GET', `/api/jurors/${saved.id}?token=${encodeURIComponent(saved.token)}`);
      Object.assign(state, saved, { tracks: toTracks(r.juror.tracks), votes: r.juror.votes || {} });
      if (r.juror.completedAt) {
        finish();
        showPresented(r.presented);
      } else startListening();
    } catch (ex) {
      if (ex.status === 404) localStorage.removeItem(STORE);
      show('step-form');
    }
  }

  init();
})();
