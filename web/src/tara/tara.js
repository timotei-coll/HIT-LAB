// Romania noaptea, in 3D: relief adevarat, cate o lumina pentru fiecare bot, drumuri de lumina cand piesa trece mai departe.
//   const tara = await createTara(element, population)   // population = raspunsul de la /api/population
//   tara.crowd(event)        // evenimentul "action" din live.js: { person, action, lines: [[de_la, la, stare, pas], ...] }
//   tara.level(0..1)         // basul piesei, ca drumurile sa lumineze pe ritm
//   tara.states(list)        // starea fiecarui bot: -2 stins, -1 aprins, 0 n-a auzit, 1 skip, 2 ascultat, 3 iubit; null = doar luminile
//   tara.view('tara') / tara.view({ agent: 12 }) / tara.view({ counties: ['NT'] }) / tara.view({ cam: { far: 12, pitch: 40 } })
//   tara.dawn(5)             // luminile se aprind din mijlocul tarii spre margini; porneste cu { dark: true }
//   tara.hop(index, putere)  // judetul sare (index din judete.json)
import { gsap } from 'gsap'
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import COUNTIES from './judete.json'
import { makePaths } from './rauri.js'
import { FINAL, HALO, LIGHTS, RIVER, SKY, TERRAIN } from './shadere.js'

const WEST = 18.6, EAST = 31.4, SOUTH = 42.8, NORTH = 49.1, COS = 0.695 // la fel in pregateste.py
const X = (lon) => (lon - 24.97) * COS, Z = (lat) => 45.75 - lat
const TALL = 0.62 // cat din inaltimea din fisier se vede; la fel in shadere.js
const GOLD = [1, 0.62, 0.28], BLUE = [0.16, 0.4, 1]
const STATE = [[0.36, 0.42, 0.55], [1, 0.2, 0.24], [0.4, 0.74, 1], [1, 0.26, 0.6]] // n-a auzit, skip, ascultat, iubit
const RIVER_SPEED = 1.5, MAX_RIVERS = 60, MAX_PEOPLE = 40
const index = new Map(COUNTIES.map(([code], i) => [code, i]))
const clamp = THREE.MathUtils.clamp

async function pixels(url) {
  const image = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })
  c.width = image.width; c.height = image.height
  g.drawImage(image, 0, 0)
  return g.getImageData(0, 0, image.width, image.height)
}

function cityGlow(population) { // lumina oraselor: unde sunt multi boti, pamantul e luminat
  const w = 1024, h = 725, c = document.createElement('canvas'), small = document.createElement('canvas'), g = small.getContext('2d'), out = c.getContext('2d')
  c.width = small.width = w; c.height = small.height = h
  g.fillRect(0, 0, w, h); out.fillRect(0, 0, w, h) // fond negru, altfel transparenta strica marginile
  g.globalCompositeOperation = 'lighter'
  g.fillStyle = 'rgb(120,120,120)'
  for (let i = 0; i < population.lon.length; i++) g.fillRect((population.lon[i] - WEST) / (EAST - WEST) * w - 1, (NORTH - population.lat[i]) / (NORTH - SOUTH) * h - 1, 2, 2)
  out.globalCompositeOperation = 'lighter'
  for (const [blur, alpha] of [[1.5, 0.8], [5, 1], [13, 1]]) { out.filter = `blur(${blur}px)`; out.globalAlpha = alpha; out.drawImage(small, 0, 0) }
  const t = new THREE.CanvasTexture(c)
  t.flipY = false
  return t
}

export async function createTara(host, population, { onFrame = () => {}, dark = false } = {}) {
  const loader = new THREE.TextureLoader()
  const [raw, relief, borders] = await Promise.all([pixels('/tara/inaltimi.png'), loader.loadAsync('/tara/relief.jpg'), loader.loadAsync('/tara/granite.jpg')])
  const W = raw.width, H = raw.height, high = new Float32Array(W * H), ids = new Uint8Array(W * H)
  for (let i = 0; i < W * H; i++) { high[i] = (raw.data[i * 4] * 256 + raw.data[i * 4 + 1]) / 65535 * 0.4 * TALL; ids[i] = raw.data[i * 4 + 2] }
  const cell = (u, v) => Math.round(clamp(v, 0, 1) * (H - 1)) * W + Math.round(clamp(u, 0, 1) * (W - 1))
  const ground = (lon, lat) => high[cell((lon - WEST) / (EAST - WEST), (NORTH - lat) / (NORTH - SOUTH))]

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
  host.append(renderer.domElement)
  const gl = renderer.getContext(), card = String(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER))
  const weak = /intel|uhd|iris|swiftshader|basic render|radeon\(tm\) graphics|vega \d/i.test(card) // placa video din procesor: aceeasi harta, desenata mai usor
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.02, 60)
  for (const t of [relief, borders]) { t.flipY = false; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.colorSpace = THREE.NoColorSpace }
  const idTexture = new THREE.DataTexture(ids, W, H, THREE.RedFormat)
  idTexture.unpackAlignment = 1; idTexture.needsUpdate = true

  const time = { value: 0 }, size = { value: new THREE.Vector2() }, lift = { value: new Float32Array(43) }, glow = { value: new Float32Array(43) }
  const shared = { time, size, lift, glow, dim: { value: 1 }, only: { value: new Float32Array(43).fill(1) }, focus: { value: 0 }, dawn: { value: dark ? 0 : 1 }, level: { value: 0.35 }, vivid: { value: 0 } }

  // ---- pamantul
  const NX = weak ? 460 : 820, NY = weak ? 326 : 580, pos = new Float32Array(NX * NY * 3), uv = new Float32Array(NX * NY * 2), idx = new Uint32Array((NX - 1) * (NY - 1) * 6)
  for (let y = 0, i = 0, k = 0; y < NY; y++) {
    for (let x = 0; x < NX; x++, i++) {
      const u = x / (NX - 1), v = y / (NY - 1)
      pos.set([X(WEST + u * (EAST - WEST)), high[cell(u, v)], Z(NORTH - v * (NORTH - SOUTH))], i * 3); uv.set([u, v], i * 2)
      if (x < NX - 1 && y < NY - 1) { idx.set([i, i + NX, i + 1, i + 1, i + NX, i + NX + 1], k); k += 6 }
    }
  }
  const land = new THREE.BufferGeometry()
  land.setAttribute('position', new THREE.BufferAttribute(pos, 3)); land.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); land.setIndex(new THREE.BufferAttribute(idx, 1))
  const terrain = new THREE.Mesh(land, new THREE.ShaderMaterial({ ...TERRAIN, uniforms: { ...shared, relief: { value: relief }, borders: { value: borders }, ids: { value: idTexture }, cities: { value: cityGlow(population) } } }))
  terrain.frustumCulled = false
  const sky = new THREE.Mesh(new THREE.SphereGeometry(40, 48, 24), new THREE.ShaderMaterial({ ...SKY, uniforms: { time }, side: THREE.BackSide, depthWrite: false }))
  sky.frustumCulled = false; sky.renderOrder = -1
  scene.add(sky, terrain)

  // ---- botii
  const n = population.lon.length, at = new Float32Array(n * 3), county = new Float32Array(n), dice = new Float32Array(n), state = new Float32Array(n).fill(-1), since = new Float32Array(n).fill(-99)
  for (let i = 0; i < n; i++) {
    at.set([X(population.lon[i]), ground(population.lon[i], population.lat[i]) + 0.008, Z(population.lat[i])], i * 3)
    county[i] = index.get(population.county[i]) + 1; dice[i] = ((i * 7919) % 997) / 997
  }
  const near = new Map(), thin = new Float32Array(n), square = (i) => Math.round(at[i * 3] * 22) * 1000 + Math.round(at[i * 3 + 2] * 22)
  for (let i = 0; i < n; i++) near.set(square(i), (near.get(square(i)) ?? 0) + 1)
  for (let i = 0; i < n; i++) thin[i] = Math.min(1, 7 / near.get(square(i))) ** 0.42 // in Bucuresti luminile nu se aduna intr-o pata alba
  const dots = new THREE.BufferGeometry(), attr = (name, array, s = 1) => { const a = new THREE.BufferAttribute(array, s); dots.setAttribute(name, a); return a }
  attr('position', at, 3); attr('county', county); attr('dice', dice); attr('thin', thin)
  const stateAttr = attr('state', state).setUsage(THREE.DynamicDrawUsage), sinceAttr = attr('since', since).setUsage(THREE.DynamicDrawUsage)
  const lights = new THREE.Points(dots, new THREE.ShaderMaterial({ ...LIGHTS, uniforms: { ...shared, colors: { value: STATE.map((c) => new THREE.Vector3(...c)) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  lights.frustumCulled = false
  scene.add(lights)

  // ---- raul de lumina
  const point = (i) => [at[i * 3], at[i * 3 + 1] + lift.value[county[i]], at[i * 3 + 2]]
  const uvOf = (i) => [(population.lon[i] - WEST) / (EAST - WEST), (NORTH - population.lat[i]) / (NORTH - SOUTH)]
  const paths = makePaths(high, W, H, (u, w) => [X(WEST + u * (EAST - WEST)), high[cell(u, w)], Z(NORTH - w * (NORTH - SOUTH))], ids)
  const gold = new THREE.Vector3(...GOLD), blue = new THREE.Vector3(...BLUE)
  let queue = [], rivers = [], hushed = [], links = [], traced = null
  const hush = { value: 0 }, HUSH = 1.15 // retelele botilor: albastre, subtiri, toate cu aceeasi lumina
  const later = (when, run) => queue.push({ when, run })
  const spring = Array.from({ length: 43 }, () => ({ v: 0, rest: 0 }))
  function hop(i, power = 1) { spring[i + 1].v += 0.42 * power; glow.value[i + 1] = Math.min(1.4, glow.value[i + 1] + 0.7 * power) }
  function wake(i, s) { state[i] = s; since[i] = time.value; stateAttr.needsUpdate = sinceAttr.needsUpdate = true }

  /** Raul de lumina de la un bot spre altii. Intoarce dupa cate secunde ajunge la fiecare. */
  function river(from, targets, when, color = gold, speed = RIVER_SPEED, seconds = 0, wide = 1, background = false, about = null) { // seconds = ajunge exact in atatea secunde, oricat de departe e
    const { branches, length } = paths(uvOf(from), targets.map(uvOf)), p = [], ahead = [], info = [], index = []
    if (seconds) speed = Math.max(0.02, ...length) / seconds
    for (const b of branches) {
      const first = p.length / 3, last = b.points.length - 1
      b.points.forEach((q, i) => {
        const a = i < last ? b.points[i + 1] : q.map((v, k) => v * 2 - b.points[i - 1][k])
        for (const side of [-1, 1]) { p.push(...q); ahead.push(...a); info.push(side, when + b.along[i] / speed, b.flow[i]) }
        if (i < last) { const k = first + i * 2; index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3) }
      })
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('ahead', new THREE.Float32BufferAttribute(ahead, 3)); g.setAttribute('info', new THREE.Float32BufferAttribute(info, 3)); g.setIndex(index)
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...RIVER, uniforms: { ...shared, color: { value: color }, wide: { value: wide }, fade: background ? hush : { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))
    mesh.frustumCulled = false; scene.add(mesh)
    if (about) for (const b of branches) links.push({ ...about(b.to), from, to: targets[b.to], mesh, points: b.points, flow: b.flow, when: b.along.map((l) => when + l / speed) })
    if (background) { hushed.push(mesh); return length.map((l) => l / speed) }
    rivers.push(mesh)
    if (rivers.length > MAX_RIVERS) drop(rivers[0])
    return length.map((l) => l / speed)
  }
  function drop(mesh) {
    rivers = rivers.filter((r) => r !== mesh); links = links.filter((l) => l.mesh !== mesh)
    gsap.to(mesh.material.uniforms.fade, { value: 0, duration: 1, onComplete: () => { scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose() } })
  }

  // ---- oamenii din sala
  const haloAt = new THREE.BufferAttribute(new Float32Array(MAX_PEOPLE * 3), 3), haloSince = new THREE.BufferAttribute(new Float32Array(MAX_PEOPLE).fill(1e9), 1), halo = new THREE.BufferGeometry()
  halo.setAttribute('position', haloAt); halo.setAttribute('since', haloSince)
  const halos = new THREE.Points(halo, new THREE.ShaderMaterial({ ...HALO, uniforms: { ...shared, color: { value: gold } }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }))
  halos.frustumCulled = false; scene.add(halos)
  const people = new Map()
  function person(i) { // apare lumina aurie
    if (people.has(i) || people.size >= MAX_PEOPLE) return
    const k = people.size
    people.set(i, k); haloAt.setXYZ(k, ...point(i)); haloSince.setX(k, time.value); haloAt.needsUpdate = haloSince.needsUpdate = true
  }

  // ---- camera: o drona care nu sta niciodata chiar pe loc
  const cam = { x: 0, y: 0, z: 0.1, far: 8.8, pitch: 56, yaw: 0, shift: 0, rise: 0, sway: 1 }, mouse = { x: 0, y: 0, sx: 0, sy: 0 }
  const move = (e) => { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = e.clientY / innerHeight * 2 - 1 }
  addEventListener('pointermove', move)
  const wide = () => Math.max(1, 1.62 / camera.aspect) // pe ecran ingust se departeaza
  function view(where, seconds = 2.4) {
    let to = { x: 0, y: 0, z: 0.38, far: 9.3 * wide(), pitch: 56, yaw: 0 }, chosen = null
    if (where?.agent != null) {
      const [x, y, z] = point(where.agent)
      to = { x, y, z: z - 0.12, far: where.far ?? 2.1, pitch: where.pitch ?? 34, yaw: where.yaw ?? (x > 0 ? 16 : -16) }
      const turn = THREE.MathUtils.degToRad(to.yaw), aside = (where.aside ?? 0) * to.far // cat la dreapta ecranului sta botul
      to.x -= Math.cos(turn) * aside; to.z += Math.sin(turn) * aside
    }
    if (where?.counties?.length) {
      chosen = new Set(where.counties.map((c) => index.get(c) + 1))
      let x0 = 9, x1 = -9, z0 = 9, z1 = -9
      for (let i = 0; i < n; i++) if (chosen.has(county[i])) { x0 = Math.min(x0, at[i * 3]); x1 = Math.max(x1, at[i * 3]); z0 = Math.min(z0, at[i * 3 + 2]); z1 = Math.max(z1, at[i * 3 + 2]) }
      to = { x: (x0 + x1) / 2, y: 0.05, z: (z0 + z1) / 2, far: clamp(Math.max((x1 - x0) / camera.aspect * 1.25, z1 - z0) * 2.5 + 0.5, 1.5, 8.8), pitch: 46, yaw: -8 }
    }
    if (where?.cam) to = { ...to, ...where.cam, far: (where.cam.far ?? 9.3) * wide() }
    for (let i = 1; i < 43; i++) shared.only.value[i] = !chosen || chosen.has(i) ? 1 : 0
    gsap.to(shared.focus, { value: chosen ? 1 : 0, duration: seconds, ease: 'power2.inOut', overwrite: true })
    if (!seconds) { gsap.killTweensOf(cam); Object.assign(cam, to) } else gsap.to(cam, { ...to, duration: seconds, ease: 'power3.inOut', overwrite: 'auto' })
  }

  // ---- imaginea finala
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: weak ? 0 : 4 })
  const composer = new EffectComposer(renderer, target), bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.62, 0.55, 0.5), final = new ShaderPass(FINAL)
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(final)
  const least = weak ? 0.6 : 0.7, part = weak ? 4 : 2
  let ratio = weak ? 0.75 : Math.min(devicePixelRatio, 1.5)
  function fit() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1
    renderer.setPixelRatio(ratio); renderer.setSize(w, h); composer.setPixelRatio(ratio); composer.setSize(w, h)
    bloom.setSize(w * ratio / part, h * ratio / part)
    camera.aspect = w / h; camera.updateProjectionMatrix(); size.value.set(w * ratio, h * ratio)
  }
  const watch = new ResizeObserver(() => { fit(); if (!frame) composer.render() }) // harta oprita se redeseneaza o data, altfel ramane neagra
  watch.observe(host); fit(); view('tara', 0)

  const v = new THREE.Vector3()
  function screen(i) { // unde se vede botul, in pixeli, pentru etichete
    v.set(...point(i)).project(camera)
    return { x: (v.x + 1) / 2 * host.clientWidth, y: (1 - v.y) / 2 * host.clientHeight, seen: v.z < 1 }
  }

  let frame, last = performance.now(), slow = 0, good = 0
  function draw(now) {
    frame = requestAnimationFrame(draw)
    const real = Math.max(0, now - last), dt = Math.min(0.05, real / 1000)
    last = now; time.value += dt
    const due = queue.filter((q) => q.when <= time.value)
    if (due.length) { queue = queue.filter((q) => q.when > time.value); due.forEach((q) => q.run()) }
    for (let i = 1; i < 43; i++) { // judetele: un arc care se linisteste
      const s = spring[i], h = lift.value[i]
      s.v += ((s.rest - h) * 90 - s.v * 7) * dt; lift.value[i] = Math.max(-0.02, h + s.v * dt)
      glow.value[i] += ((s.rest ? 0.34 : 0) - glow.value[i]) * Math.min(1, dt * 1.3)
    }
    mouse.sx += (mouse.x - mouse.sx) * dt * 2; mouse.sy += (mouse.y - mouse.sy) * dt * 2
    const yaw = THREE.MathUtils.degToRad(cam.yaw + cam.sway * (Math.sin(time.value * 0.13) * 2.2 + mouse.sx * 3.5)), pitch = THREE.MathUtils.degToRad(clamp(cam.pitch + cam.sway * (Math.sin(time.value * 0.17) * 0.8 - mouse.sy * 2), 12, 86))
    camera.position.set(cam.x + Math.sin(yaw) * Math.cos(pitch) * cam.far, cam.y + Math.sin(pitch) * cam.far, cam.z + Math.cos(yaw) * Math.cos(pitch) * cam.far)
    camera.lookAt(cam.x, cam.y, cam.z)
    if (cam.shift || cam.rise || camera.view?.enabled) camera.setViewOffset(host.clientWidth, host.clientHeight, -cam.shift * host.clientWidth, cam.rise * host.clientHeight, host.clientWidth, host.clientHeight)
    final.uniforms.time.value = time.value % 10
    composer.render()
    onFrame(now)
    // daca placa video nu tine pasul, scade putin claritatea, nu fluiditatea
    if (real > 24 && real < 200) slow++; else good++
    if (slow + good >= (weak ? 30 : 90)) { if (slow > good && ratio > least) { ratio = Math.max(least, ratio * 0.82); fit() } slow = good = 0 }
  }
  frame = requestAnimationFrame(draw)

  return {
    cam, screen, view, hop, person, shared, weak,
    /** Sare peste aprinderea luminilor, cand harta se pregateste sub un video. */
    settle() { time.value += 3 },
    /** Harta e acoperita (de videoul de intrare): un cadru de incalzire, apoi nu mai consuma placa video pana la resume(). */
    pause() { if (!frame) return; composer.render(); cancelAnimationFrame(frame); frame = 0 },
    resume() { if (frame) return; last = performance.now(); slow = good = 0; frame = requestAnimationFrame(draw) },
    dawn(seconds = 5) { gsap.fromTo(shared.dawn, { value: 0 }, { value: 1, duration: seconds, ease: 'power1.inOut' }) },
    wake,
    get ratio() { return ratio },
    states(list) {
      for (let i = 0; i < n; i++) { const s = list ? list[i] : -1; if (state[i] !== s) { state[i] = s; since[i] = time.value + dice[i] * 0.5 } }
      stateAttr.needsUpdate = sinceAttr.needsUpdate = true
    },
    /** Cineva din sala a facut ceva. Intoarce cate judete atinge si in cate secunde se termina. */
    crowd({ person: who, action = 'repost', lines = [] }) {
      const now = time.value, me = who.agent_id, touched = new Set(), got = new Map([[me, now + 0.15]])
      person(me); haloSince.setX(people.get(me) ?? 0, now); haloSince.needsUpdate = true
      if (action === 'skip' || action === 'dislike') return { counties: 0, end: 0 }
      if (lines.length) gsap.to(shared.dim, { value: Math.min(0.5, shared.dim.value), duration: 1.2, overwrite: true }) // orasele se sting putin, ca sa se vada drumul
      let end = 0
      const bySource = Map.groupBy(lines, (l) => l[0])
      for (const [from, list] of bySource) { // in ordinea pasilor: cine trimite a primit deja
        const start = got.get(from) ?? now, first = from === me
        const times = river(from, list.map((l) => l[1]), start, gold, first ? RIVER_SPEED : RIVER_SPEED * 1.5, 0, 1.45, false, (k) => ({ kind: 'sala', action, step: list[k][3], state: list[k][2] }))
        list.forEach(([, to, s], i) => {
          const when = start + times[i]
          got.set(to, when + 0.25); end = Math.max(end, when - now); touched.add(county[to])
          later(when, () => wake(to, s))
        })
      }
      if (hushed.length && lines.length) gsap.timeline({ overwrite: true }).to(hush, { value: HUSH * 0.6, duration: 0.4 }).to(hush, { value: HUSH, duration: 2 }, end + 3) // sala trece in fata botilor
      return { counties: touched.size, end }
    },
    /** Cateva retele de boti, in spatele celor din sala: [{ from, to: [...], days: [...] }]. Fara lista, dispar. */
    background(list) {
      gsap.killTweensOf(hush)
      for (const m of hushed) { scene.remove(m); m.geometry.dispose(); m.material.dispose() }
      links = links.filter((l) => !hushed.includes(l.mesh)); hushed = []; hush.value = list ? HUSH : 0
      const got = new Map(), now = time.value
      list?.forEach(({ from, to, days }, k) => {
        const start = got.get(from) ?? now + 0.4 + k * 0.5, times = river(from, to, start, blue, RIVER_SPEED * 0.8, 0, 0.7, true, (j) => ({ kind: 'bot', day: days[j] }))
        to.forEach((t, i) => got.set(t, start + times[i] + 0.2))
      })
    },
    /** Drumul de sub mouse: { from, to, kind, step, state, day, more }, sau null. Cele ale salii se prind mai usor. */
    link(x, y, reach = 13) {
      let best = null, score = reach
      for (const l of links) {
        for (let i = 0; i < l.points.length; i += 2) {
          if (l.when[i] > time.value) break
          const [a, b, c] = l.points[i]
          v.set(a, b + 0.012, c).project(camera)
          const far = Math.hypot((v.x + 1) / 2 * host.clientWidth - x, (1 - v.y) / 2 * host.clientHeight - y), s = l.kind === 'sala' ? far * 0.7 : far
          if (far < reach && s < score) { score = s; best = { ...l, more: l.flow[i] - 1 } }
        }
      }
      return best
    },
    /** Aprinde doar drumul ales. */
    trace(l) {
      if (traced) { const old = traced; traced = null; gsap.to(old.material.uniforms.fade, { value: 0, duration: 0.3, onComplete: () => { scene.remove(old); old.geometry.dispose(); old.material.dispose() } }) }
      if (!l) return
      river(l.from, [l.to], time.value, new THREE.Vector3(0.85, 0.95, 1.1), RIVER_SPEED, 0.45, 2)
      traced = rivers.pop()
    },
    calm() { queue = []; rivers.forEach(drop); spring.forEach((s) => { s.rest = 0 }); gsap.to(shared.dim, { value: 1, duration: 1.2, overwrite: true }) },
    leave() { people.clear(); haloSince.array.fill(1e9); haloSince.needsUpdate = true },
    dim(v, seconds = 1.4) { gsap.to(shared.dim, { value: v, duration: seconds, overwrite: true }) },
    /** Ridica imaginea cu o parte din inaltime, ca sa ramana loc jos. */
    rise(part, seconds = 1.6) { if (seconds) gsap.to(cam, { rise: part, duration: seconds, ease: 'power3.inOut', overwrite: 'auto' }); else cam.rise = part },
    /** 1 = culorile starilor se vad curat (rosu, albastru, roz), fara miez alb; 0 = luminile obisnuite. */
    vivid(v, seconds = 1) { gsap.to(shared.vivid, { value: v, duration: seconds, overwrite: true }) },
    /** Cineva din simulare ii trimite piesa altcuiva: un fir albastru de lumina. */
    send(from, to, seconds = 0.6) { if (rivers.length > 22) drop(rivers[0]); river(from, [to], time.value, blue, RIVER_SPEED, seconds) },
    /** Cel mai apropiat om de un punct de pe ecran, sau -1. weight(i): mai mic = mai usor de prins, Infinity = nu se poate. */
    pick(x, y, weight = () => 1, reach = 26) {
      let best = -1, score = reach
      for (let i = 0; i < n; i++) {
        const p = screen(i), dx = Math.abs(p.x - x), dy = Math.abs(p.y - y)
        if (dx > reach || dy > reach || !p.seen) continue
        const far = Math.hypot(dx, dy), s = far * weight(i)
        if (far < reach && s < score) { score = s; best = i }
      }
      return best
    },
    countyOf: (i) => population.county[i],
    /** Muta imaginea spre dreapta cu o parte din latime (0.2 = o cincime), ca sa ramana loc pentru text. */
    shift(part, seconds = 1.6) { gsap.to(cam, { shift: camera.aspect > 1.2 ? part : 0, duration: seconds, ease: 'power3.inOut', overwrite: 'auto' }) },
    /** 0 = camera sta neclintita (ca sa se potriveasca cu un video filmat din acelasi loc), 1 = pluteste usor. */
    sway(v, seconds = 1.6) { gsap.to(cam, { sway: v, duration: seconds, ease: 'power2.inOut', overwrite: 'auto' }) },
    /** Cat de tare se aude basul acum, 0–1: drumurile lumineaza pe ritmul piesei. */
    level(v) { shared.level.value += (v - shared.level.value) * 0.35 },
    destroy() { cancelAnimationFrame(frame); watch.disconnect(); removeEventListener('pointermove', move); gsap.killTweensOf(cam); composer.dispose(); renderer.dispose(); renderer.domElement.remove() },
  }
}
