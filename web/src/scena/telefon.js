// Telefonul de sticla de la final. Ecranul cald se deschide din mijloc si arata clipurile HitTok (ecran.js).
//   const phone = createPhone(canvas); phone.show(canvasulCuClipul); phone.open(); phone.close(); phone.empty(); phone.draw(proaspat); phone.destroy()
// Masurat in pixeli: in planul telefonului, o unitate din scena este un pixel de pe ecran.
import { gsap } from 'gsap'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

const FOV = 24, LOOK = 0.2 // cat e intors spre harta, in radiani
const GOLD = 'vec3(1., .68, .34)'

const GLASS = {
  vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main() { vUv = uv; vec4 v = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -v.xyz; gl_Position = projectionMatrix * v; }',
  fragmentShader: /* glsl */`
uniform sampler2D feed; uniform vec2 box; uniform float paper, glow, time; varying vec2 vUv; varying vec3 vN, vV;
float round_(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void main() {
  vec2 p = (vUv - .5) * box; float edge = round_(p, box * .5, box.x * .135), px = fwidth(edge);
  float inside = smoothstep(px, -px, edge + box.x * .022), a = smoothstep(px, -px, edge);
  float island = smoothstep(px, -px, round_(p - vec2(0., box.y * .5 - box.x * .085), vec2(box.x * .13, box.x * .036), box.x * .036));
  vec3 col = vec3(.006, .009, .018);
  float breath = .9 + .1 * sin(time * 1.3);
  col += ${GOLD} * glow * breath * (.75 * exp(-dot(p, p) / (box.x * box.x * .085)) + .16 * exp(-dot(p, p) / (box.x * box.x * .45)));
  // clipul se deschide din mijloc
  float open = smoothstep(0., .16, paper * 1.35 - length(p / box.y)), rim = exp(-pow((paper * 1.35 - .06 - length(p / box.y)) * 14., 2.)) * step(.001, paper) * (1. - paper);
  col = mix(col, texture2D(feed, vUv).rgb, open) + ${GOLD} * rim * .8;
  col = mix(col * inside, vec3(.004), island);
  vec3 r = reflect(-normalize(vV), normalize(vN)); // o dunga de lumina pe sticla
  col += vec3(.5, .66, 1.) * (smoothstep(.03, .0, abs(r.x * .9 + r.y * .55 - .1)) * .05 + pow(1. - abs(dot(normalize(vN), normalize(vV))), 3.) * .3) * (1. - .8 * open);
  gl_FragColor = vec4(col, a);
}`,
}

const AURA = {
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform float glow, paper; varying vec2 vUv; void main() { float r = length(vUv - .5) * 2.; gl_FragColor = vec4(mix(${GOLD}, vec3(.62, .76, 1.), paper), pow(max(0., 1. - r), 2.2) * (.2 * glow + .24 * paper)); }`,
}

const SPARKS = { // praf auriu care urca incet in jurul telefonului
  vertexShader: 'attribute vec3 info; uniform float time, rise, ratio; uniform vec2 box; varying float vA; void main() { float k = fract(info.x + time * (.018 + info.y * .03)); vec3 p = position; p.y += (k - .5) * box.y * 1.5; p.x += sin(time * .5 + info.z * 30.) * box.x * .05; vA = sin(k * 3.1416) * rise * (.35 + .65 * info.z) * (.7 + .3 * sin(time * 2. + info.y * 40.)); vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = box.x * ratio * (.012 + .03 * info.z * info.z); }',
  fragmentShader: `varying float vA; void main() { float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; gl_FragColor = vec4(mix(${GOLD}, vec3(1., .95, .84), smoothstep(.4, .0, r)), (pow(1. - r, 2.2)) * vA); }`,
}

function rounded(w, h, r) {
  const s = new THREE.Shape(), x = w / 2, y = h / 2
  s.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y).lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y)
  return s
}

export function createPhone(canvas, { look = LOOK, sparks = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }), ratio = Math.min(devicePixelRatio, 1.5)
  renderer.setPixelRatio(ratio); renderer.toneMapping = THREE.ACESFilmicToneMapping
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 10, 20000), phone = new THREE.Group(), pmrem = new THREE.PMREMGenerator(renderer)
  const room = pmrem.fromScene(new RoomEnvironment(), 0.04); scene.environment = room.texture; scene.environmentIntensity = 1.5; pmrem.dispose()
  const blue = new THREE.DirectionalLight(0x7fa8ff, 2.4), warm = new THREE.DirectionalLight(0xffc27a, 1.6)
  blue.position.set(1.4, 0.8, 0.5); warm.position.set(-1, -0.4, 0.8); scene.add(phone, blue, warm)
  const empty = new THREE.DataTexture(new Uint8Array(4), 1, 1); empty.needsUpdate = true
  const u = { feed: { value: empty }, box: { value: new THREE.Vector2(1, 1) }, paper: { value: 0 }, glow: { value: 1 }, time: { value: 0 }, rise: { value: 0 }, ratio: { value: ratio } }
  const metal = new THREE.MeshPhysicalMaterial({ color: 0x141a28, metalness: 1, roughness: 0.24, clearcoat: 0.6, clearcoatRoughness: 0.2 })
  const body = new THREE.Mesh(new THREE.BufferGeometry(), metal), glass = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ ...GLASS, uniforms: u, transparent: true }))
  const keys = [0, 1, 2].map(() => new THREE.Mesh(new THREE.BufferGeometry(), metal))
  const aura = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ ...AURA, uniforms: u, transparent: true, depthWrite: false }))
  glass.renderOrder = 2; aura.renderOrder = -1
  phone.add(body, glass, ...keys); scene.add(aura)
  let dust = null
  if (sparks) {
    dust = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ ...SPARKS, uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
    dust.frustumCulled = false; scene.add(dust)
  }
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 }, life = { sway: 0 }
  const move = (e) => { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = e.clientY / innerHeight * 2 - 1 }
  addEventListener('pointermove', move)
  let timeline = null

  function fit() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1, high = Math.min(h * 0.9, w * 0.86 / 0.48), wide = high * 0.48, deep = wide * 0.085
    renderer.setSize(w, h, false)
    camera.aspect = w / h; camera.position.z = h / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2)); camera.updateProjectionMatrix()
    for (const m of [body, glass, ...keys]) m.geometry.dispose()
    body.geometry = new THREE.ExtrudeGeometry(rounded(wide - deep * 0.5, high - deep * 0.5, wide * 0.145), { depth: deep * 0.5, bevelEnabled: true, bevelThickness: deep * 0.25, bevelSize: deep * 0.25, bevelSegments: 6, curveSegments: 24 }).translate(0, 0, -deep * 0.75 - 1)
    glass.geometry = new THREE.PlaneGeometry(wide * 0.985, high * 0.9925); u.box.value.set(wide * 0.985, high * 0.9925)
    keys.forEach((k, i) => { const tall = high * [0.1, 0.062, 0.062][i]; k.geometry = new THREE.BoxGeometry(deep * 0.22, tall, deep * 0.3).translate((i ? -1 : 1) * wide * 0.502, high * [0.16, 0.2, 0.12][i], -deep * 0.5) })
    aura.scale.set(wide * 2.2, high * 1.5, 1); aura.position.z = -wide * 0.4
    if (dust) {
      const p = [], info = []
      for (let i = 0; i < 170; i++) { const a = Math.random() * Math.PI * 2, r = wide * (0.5 + Math.random() * 0.55); p.push(Math.cos(a) * r, 0, Math.sin(a) * r * 0.9); info.push(Math.random(), Math.random(), Math.random()) }
      dust.geometry.dispose(); dust.geometry = new THREE.BufferGeometry()
      dust.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); dust.geometry.setAttribute('info', new THREE.Float32BufferAttribute(info, 3))
    }
  }
  const watch = new ResizeObserver(fit)
  watch.observe(canvas); fit()
  const stop = () => { timeline?.kill(); timeline = null }

  return {
    show(picture) { if (u.feed.value !== empty) u.feed.value.dispose(); const t = u.feed.value = new THREE.CanvasTexture(picture); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter },
    /** Ecranul cald si gol, exact ca in ultimul cadru al videoului. */
    empty() { stop(); u.paper.value = u.rise.value = 0; u.glow.value = 1; life.sway = 0 },
    /** Ecranul se inchide la loc si telefonul sta nemiscat, ca in primul cadru al videoului. */
    close(seconds = 1.2) { stop(); timeline = gsap.timeline({ defaults: { duration: seconds, ease: 'power2.inOut' } }).to(u.paper, { value: 0 }, 0).to(u.glow, { value: 1 }, 0).to(life, { sway: 0 }, 0) },
    open() {
      stop()
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { u.paper.value = u.rise.value = 1; return }
      timeline = gsap.timeline().to(life, { sway: 1, duration: 2.5 }, 0).fromTo(u.paper, { value: 0 }, { value: 1, duration: 1.3, ease: 'power2.inOut' }, 0.2).to(u.glow, { value: 0.5, duration: 1 }, 0.4).to(u.rise, { value: 1, duration: 2.5 }, 0.6)
    },
    draw(fresh) {
      if (fresh) u.feed.value.needsUpdate = true
      const t = performance.now() / 1000 % 1000
      u.time.value = t
      mouse.sx += (mouse.x - mouse.sx) * 0.04; mouse.sy += (mouse.y - mouse.sy) * 0.04
      phone.rotation.set(0.03 + life.sway * (Math.sin(t * 0.6) * 0.012 + mouse.sy * 0.05), look + life.sway * (Math.sin(t * 0.45) * 0.03 + mouse.sx * 0.07), -0.012)
      phone.position.y = life.sway * Math.sin(t * 0.8) * 4
      renderer.render(scene, camera)
    },
    destroy() { stop(); gsap.killTweensOf(life); watch.disconnect(); removeEventListener('pointermove', move); scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose() }); u.feed.value.dispose(); empty.dispose(); room.dispose(); renderer.dispose() },
  }
}
