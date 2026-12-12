/*
 * Ecranul mare: codul QR, harta României cu populația virtuală HIT-LAB, jurații
 * și unde ajunge TikTok-ul piesei prezentate, după reacțiile lor din HitTok.
 */
(function () {
  'use strict';
  const C = window.JURIU_CONFIG;
  const $ = (id) => document.getElementById(id);
  const counties = new Map(C.COUNTIES.map((c) => [c.code, c]));
  const trackById = new Map(C.TRACKS.map((t) => [t.id, t]));
  const adminKey = new URLSearchParams(location.search).get('key') || '';
  const GROW_SECONDS = 0.9; // cât durează să „curgă” o linie nouă pe hartă
  const VERB = { repost: 'a dat repost', share: 'a trimis clipul', comment: 'a comentat', like: 'a dat like' };
  // „3 oameni”, dar „20 de oameni” (în română, de la 20 în sus apare „de”).
  const oameni = (n) => (n % 100 >= 20 || (n >= 100 && n % 100 === 0) ? 'de oameni' : n === 1 ? 'om' : 'oameni');

  const state = {
    jurors: new Map(),    // id -> jurat
    arrivedAt: new Map(), // id -> momentul apariției (pentru puls)
    pop: null,            // { n, lat[], lon[] } populația virtuală
    geo: null,            // poligoanele județelor
    presented: null,      // piesa prezentată
    spread: null,         // ultima distribuire primită de la server
    born: new Map(),      // "de_la>la" -> când a apărut linia (performance.now)
    lastReach: new Map(), // juratId -> câți oameni atinsese data trecută
  };

  // Contur aproximativ, folosit doar dacă lipsește data/real/romania_counties.geojson.
  const OUTLINE = [
    [20.26, 46.12], [20.75, 46.28], [21.18, 46.4], [21.45, 46.7], [21.7, 47.0], [22.0, 47.4], [22.4, 47.75],
    [22.9, 47.98], [23.5, 47.98], [24.2, 47.9], [24.9, 47.72], [25.3, 47.9], [26.2, 48.0], [26.62, 48.26],
    [27.2, 47.85], [27.8, 47.3], [28.2, 46.9], [28.1, 46.4], [28.2, 45.95], [28.2, 45.47], [28.7, 45.25],
    [29.4, 45.4], [29.7, 45.15], [29.6, 44.85], [28.95, 44.5], [28.65, 44.0], [28.58, 43.74], [27.95, 43.85],
    [27.3, 44.12], [26.6, 44.0], [25.9, 43.7], [25.37, 43.63], [24.5, 43.72], [23.6, 43.82], [22.93, 43.84],
    [22.95, 44.1], [22.7, 44.25], [22.45, 44.65], [22.0, 44.5], [21.4, 44.78], [21.5, 45.15], [20.8, 45.5],
  ];

  // ---------- proiecția hărții ----------
  const canvas = $('map');
  const ctx = canvas.getContext('2d');
  const bg = document.createElement('canvas'); // fundalul: județe + populație, redesenat doar la redimensionare
  let W = 0, H = 0, DPR = 1, proj = null;

  function resize() {
    const r = $('map-wrap').getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = bg.width = W * DPR; canvas.height = bg.height = H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const lon0 = 20.2, lon1 = 29.8, lat0 = 43.6, lat1 = 48.3, k = Math.cos(46 * Math.PI / 180);
    const pad = 60, mapW = (lon1 - lon0) * k, mapH = lat1 - lat0;
    const s = Math.min((W - pad * 2) / mapW, (H - pad * 2) / mapH);
    const ox = (W - mapW * s) / 2, oy = (H - mapH * s) / 2;
    proj = (lon, lat) => [ox + (lon - lon0) * k * s, oy + (lat1 - lat) * s];
    proj.scale = s;
    drawBackground();
  }

  function drawBackground() {
    const g = bg.getContext('2d');
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    const grad = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7);
    grad.addColorStop(0, '#141428'); grad.addColorStop(1, '#0b0b14');
    g.fillStyle = grad; g.fillRect(0, 0, W, H);

    const ring = (pts) => { pts.forEach(([lon, lat], i) => { const [x, y] = proj(lon, lat); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); };
    g.beginPath();
    if (state.geo) for (const poly of state.geo) for (const r of poly) ring(r);
    else ring(OUTLINE);
    g.fillStyle = 'rgba(255,255,255,.035)'; g.fill('evenodd');
    g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 1; g.stroke();

    // Populația virtuală: 10.000 de puncte mici.
    if (state.pop) {
      g.fillStyle = 'rgba(255,255,255,.22)';
      for (let i = 0; i < state.pop.n; i++) {
        const [x, y] = proj(state.pop.lon[i], state.pop.lat[i]);
        g.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
      }
    }
  }

  const agentXY = (i) => proj(state.pop.lon[i], state.pop.lat[i]);
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  // Juratul stă pe harta în locul omului virtual care îl reprezintă (sau lângă reședința județului).
  function position(j) {
    if (state.pop && Number.isInteger(j.agentId)) return agentXY(j.agentId);
    const c = counties.get(j.county);
    const [x, y] = proj(c.lon, c.lat);
    const h = hash(j.id), a = (h % 360) * Math.PI / 180, r = (6 + ((h >>> 9) % 26)) * (proj.scale / 110);
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  }

  // ---------- desenul ----------
  function glowDot(x, y, r, color, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = color; ctx.shadowBlur = r * 4;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0; ctx.fillStyle = '#fff'; ctx.globalAlpha = alpha * 0.8;
    ctx.beginPath(); ctx.arc(x, y, r * 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function label(x, y, text) {
    ctx.save();
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(11,11,20,.85)';
    ctx.strokeText(text, x, y - 12);
    ctx.fillStyle = '#f2f2f7';
    ctx.fillText(text, x, y - 12);
    ctx.restore();
  }

  function frame(now) {
    if (!proj) resize();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bg, 0, 0);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    // Liniile TikTok-ului: de la jurat la prietenii lui, apoi mai departe (la repost).
    const s = state.spread;
    if (s && state.pop) {
      ctx.save();
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = 'rgba(255,77,141,.42)';
      ctx.beginPath();
      const heads = [];
      for (const [from, to] of s.edges) {
        const p = Math.min(1, (now - (state.born.get(`${from}>${to}`) || 0)) / 1000 / GROW_SECONDS);
        const [x1, y1] = agentXY(from), [x2, y2] = agentXY(to);
        const x = x1 + (x2 - x1) * p, y = y1 + (y2 - y1) * p;
        ctx.moveTo(x1, y1); ctx.lineTo(x, y);
        heads.push([x, y, p]);
      }
      ctx.stroke();
      ctx.restore();
      for (const [x, y, p] of heads) {
        if (p < 1) glowDot(x, y, 2.5, '#ffffff');
        else { ctx.fillStyle = '#ff4d8d'; ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill(); }
      }
    }

    // Jurații.
    const showLabels = state.jurors.size <= 120;
    for (const j of state.jurors.values()) {
      const [x, y] = position(j);
      const age = (now - (state.arrivedAt.get(j.id) || 0)) / 1000;
      const pulse = age < 4 ? 1 + Math.sin(age * 6) * 0.5 * (1 - age / 4) : 1;
      glowDot(x, y, 5 * pulse, '#ffd166');
      if (showLabels) label(x, y, j.nickname);
    }
    requestAnimationFrame(frame);
  }

  // ---------- scorul și săgeata ----------
  function renderScore() {
    const t = state.presented && trackById.get(state.presented.id);
    $('score-card').hidden = !t;
    if (!t) return;
    const s = state.spread && state.spread.trackId === t.id ? state.spread : null;
    $('score-song').textContent = `„${t.title}” · ${t.artist}`;
    $('score-num').textContent = t.hitScore != null ? t.hitScore : '–';
    // Formula lui Timotei din HitTok: rotate(-65 * tanh(puncte / 6)) grade, pe media punctelor juraților.
    const deg = s ? s.arrowDeg : 0;
    const arrow = $('arrow');
    arrow.style.transform = `rotate(${deg}deg)`;
    arrow.classList.toggle('up', deg < -4);
    arrow.classList.toggle('down', deg > 4);
    const n = s ? s.points.jurors : 0;
    const sub = [];
    if (t.hitScore == null) sub.push('Hit Score: piesa n-are încă analiză HIT-LAB.');
    else if (t.hitScoreRange) sub.push(`Hit Score din simularea HIT-LAB (între ${t.hitScoreRange[0]} și ${t.hitScoreRange[1]}).`);
    sub.push(n ? `Săgeata: ce a făcut juriul în HitTok (${n} ${n === 1 ? 'jurat' : 'jurați'}, media ${s.points.mean > 0 ? '+' : ''}${s.points.mean} puncte).`
      : 'Săgeata se mișcă după reacțiile juriului în HitTok.');
    $('score-sub').textContent = sub.join(' ');
    $('reach').textContent = s ? s.reached : 0;
    $('reach-word').textContent = oameni(s ? s.reached : 0);
    const tt = s ? s.totals : null;
    $('totals').textContent = tt
      ? `🔁 ${tt.repost} repost · ↗ ${tt.share} trimise · 💬 ${tt.comment} comentarii · ❤ ${tt.like} like · ⏭ ${tt.skip} swipe`
      : '';
  }

  function applySpread(s, animate) {
    const now = performance.now();
    if (!s) { state.spread = null; state.born.clear(); state.lastReach.clear(); renderScore(); return; }
    if (!state.spread || state.spread.trackId !== s.trackId) { state.born.clear(); state.lastReach.clear(); }
    for (const [from, to] of s.edges) {
      const key = `${from}>${to}`;
      if (!state.born.has(key)) state.born.set(key, animate ? now : 0);
    }
    // Banner: cine tocmai a dus TikTok-ul mai departe.
    if (animate) {
      for (const p of s.jurors) {
        const before = state.lastReach.get(p.id) || 0;
        if (p.reach > before && p.strongest) banner(`${p.nickname} ${VERB[p.strongest]}: TikTok-ul ajunge la încă ${p.reach - before} ${oameni(p.reach - before)}`);
      }
    }
    for (const p of s.jurors) state.lastReach.set(p.id, p.reach);
    state.spread = s;
    renderScore();
  }

  let bannerTimer = 0;
  function banner(text) {
    const b = $('banner');
    b.textContent = text; b.hidden = false;
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { b.hidden = true; }, 5000);
  }

  // ---------- QR ----------
  function renderQr(url) {
    $('join-url').textContent = url;
    try { $('qr').innerHTML = window.makeQrSvg(url, 2); } // generat local de qr.js, merge și fără internet
    catch { renderQrError(`Nu s-a putut genera codul QR. Intră pe: ${url}`); }
  }
  function renderQrError(text) {
    const box = $('qr');
    box.innerHTML = '';
    const d = document.createElement('div');
    d.className = 'qr-fallback';
    d.textContent = text;
    box.append(d);
  }

  // ---------- date + evenimente ----------
  function addJuror(j, fresh) {
    state.jurors.set(j.id, j);
    state.arrivedAt.set(j.id, fresh ? performance.now() : 0);
    $('count').textContent = state.jurors.size;
  }

  let toastTimer = 0;
  function toast(text) {
    const el = $('toast');
    el.textContent = text;
    el.classList.remove('hide');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hide'), 3000);
  }

  async function adminPost(url, body) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Admin-Key': adminKey },
      body: JSON.stringify(body || {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Ceva n-a mers.');
    return data;
  }

  function setupControls() {
    const sel = $('track');
    for (const t of C.TRACKS) sel.add(new Option(`${t.title} · ${t.artist}`, t.id));
    const run = (fn) => async () => {
      $('control-error').textContent = '';
      try { await fn(); } catch (e) { $('control-error').textContent = e.message; }
    };
    $('present').addEventListener('click', run(() => adminPost('/api/present', { trackId: sel.value })));
    $('clear-spread').addEventListener('click', run(async () => {
      if (!confirm('Ștergi toate reacțiile HitTok la piesa prezentată?')) return;
      await adminPost('/api/reset-spread');
    }));
    $('reset').addEventListener('click', run(async () => {
      if (!confirm('Ștergi toți jurații de pe hartă? Nu se poate anula.')) return;
      await adminPost('/api/reset');
    }));
  }

  function setPresented(track) {
    state.presented = track;
    if (track) $('track').value = track.id;
    renderScore();
  }

  function listen() {
    const es = new EventSource('/api/events');
    es.addEventListener('juror', (e) => {
      const j = JSON.parse(e.data);
      if (!state.jurors.has(j.id)) toast(`✨ ${j.nickname} a intrat în juriu`);
      addJuror(j, true);
    });
    es.addEventListener('present', (e) => {
      const d = JSON.parse(e.data);
      setPresented(d.track);
      applySpread(d.spread, false);
      if (d.track && !d.cleared) banner(`Acum în HitTok: „${d.track.title}” · ${d.track.artist}`);
    });
    es.addEventListener('spread', (e) => applySpread(JSON.parse(e.data), true));
    es.addEventListener('reset', () => {
      state.jurors.clear(); state.arrivedAt.clear();
      $('count').textContent = '0';
      applySpread(null);
    });
    es.addEventListener('open', loadAll); // după o reconectare, reîncărcăm totul
  }

  async function loadAll() {
    let r;
    try { r = await fetch('/api/jurors').then((x) => x.json()); } catch { return; }
    if (r.jurors.length < state.jurors.size) { state.jurors.clear(); state.arrivedAt.clear(); }
    const firstLoad = state.jurors.size === 0;
    for (const j of r.jurors) {
      const isNew = !state.jurors.has(j.id) && !firstLoad;
      if (isNew) toast(`✨ ${j.nickname} a intrat în juriu`);
      addJuror(j, isNew);
    }
    $('count').textContent = state.jurors.size;
    if ((r.presented && r.presented.id) !== (state.presented && state.presented.id)) setPresented(r.presented);
    if (!r.spread || !state.spread || r.spread.updatedAt !== state.spread.updatedAt) applySpread(r.spread, !!state.spread);
  }

  async function loadMap() {
    try {
      state.pop = await fetch('/api/population').then((x) => x.json());
    } catch { /* fără populație: rămân doar jurații */ }
    try {
      const gj = await fetch('/geo/romania.geojson').then((x) => { if (!x.ok) throw new Error(); return x.json(); });
      state.geo = gj.features.map((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates)).flat();
    } catch { /* rămâne conturul aproximativ */ }
    if (proj) drawBackground();
  }

  async function init() {
    $('event-name').textContent = C.EVENT_NAME;
    window.addEventListener('resize', resize);
    resize();
    setupControls();
    requestAnimationFrame(frame);
    if (location.protocol === 'file:') {
      renderQrError('Ecranul e deschis direct din fișier. Pornește serverul cu „node server.js” și deschide http://localhost:3000/');
      return;
    }
    loadMap();
    listen();
    setInterval(loadAll, 5000); // rezervă, dacă evenimentele live sunt blocate pe drum
    let info;
    try {
      info = await fetch('/api/info').then((x) => x.json());
    } catch {
      renderQrError('Nu mă pot conecta la server. Pornește-l cu „node server.js” în folderul juriu.');
      return;
    }
    if (info.adminRequired && !adminKey) {
      $('control-error').textContent = 'Deschide ecranul cu ?key=CHEIA_TA ca să poți alege piesa prezentată.';
    }
    renderQr(info.joinUrl);
  }

  init();
})();
