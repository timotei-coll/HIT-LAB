// Undele piesei: bare de sticla in 3D, pe aceeasi linie a timpului cu graficul de dedesubt.
//   const waves = createWaves(canvas, song); waves.draw({ at, bass, bins }); waves.grow(dinVideo); waves.destroy()
// Totul e masurat in pixeli: la baza barelor, o unitate din scena este exact un pixel de pe ecran.
import { gsap } from 'gsap'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const N = 110 // cate bare
const FOV = 16

const BAR = {
  vertexShader: /* glsl */`
attribute float index, tall; uniform float width, cell, flip; varying vec3 vN, vV; varying float vUp, vT, vTall, vDeep;
void main() {
  vec3 p = position; float top = step(0., p.y); p.y += width; p.y += top * max(tall - width * 2., 0.); // capetele raman rotunde, doar mijlocul se lungeste
  vUp = p.y / max(tall, 1.); vTall = tall; vT = (index + .5) / ${N}.; vDeep = p.y;
  p.x += (index + .5 - ${N / 2}.) * cell; p.y *= flip;
  vec4 v = modelViewMatrix * vec4(p, 1.); vN = normalMatrix * vec3(normal.x, normal.y * flip, normal.z); vV = -v.xyz;
  gl_Position = projectionMatrix * v;
}`,
  fragmentShader: /* glsl */`
uniform float at, bass, flip, time, intro; uniform vec2 chorus; varying vec3 vN, vV; varying float vUp, vT, vTall, vDeep;
void main() {
  vec3 n = normalize(vN), v = normalize(vV), r = reflect(-v, n);
  float edge = pow(1. - abs(dot(n, v)), 2.2);
  float lamp = smoothstep(.34, .42, r.x) * smoothstep(.78, .66, r.x) + .55 * smoothstep(-.62, -.56, r.x) * smoothstep(-.92, -.8, r.x) + .7 * smoothstep(.55, .9, r.y); // lampile din studio, vazute in sticla
  float done = smoothstep(.004, -.004, vT - at), near = exp(-pow((vT - at) * 26., 2.)), hot = step(chorus.x, vT) * step(vT, chorus.y);
  vec3 glass = mix(vec3(.11, .20, .42), vec3(.20, .34, .66), hot), light = mix(vec3(.16, .38, .82), vec3(.50, .70, 1.), hot);
  vec3 col = glass * (.35 + .5 * vUp) + light * done * (.30 + .55 * vUp) + vec3(.55, .74, 1.) * near * (.25 + .5 * bass) * vUp;
  col += (vec3(.45, .62, 1.) * edge * .9 + vec3(.9, .95, 1.) * lamp * (.26 + .12 * done) * smoothstep(20., 90., vTall)) * (.7 + .3 * vUp);
  col = mix(col, vec3(dot(col, vec3(.3, .5, .2))) * vec3(.8, .78, .74), step(vT, intro) * .85); // intro-ul, fara culoare
  float a = clamp(.30 + .42 * done + edge * .5 + lamp * .4 + near * .3, 0., .96);
  if (flip < 0.) a *= .24 * exp(-vDeep / 26.); // oglindirea in podea
  gl_FragColor = vec4(col, a * mix(.3, 1., smoothstep(20., 80., vTall)));
}`,
}

const BACK = { // in spatele barelor: refrenul hasurat si lumina din jurul clipei de acum
  vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: /* glsl */`
uniform float at, bass, time, span, high, live, show; uniform vec2 chorus; varying vec2 vP;
void main() {
  float t = vP.x / span + .5, y = vP.y / high;
  vec2 c = (chorus - .5) * span; float in_ = smoothstep(c.x - 1., c.x + 1., vP.x) * smoothstep(c.y + 1., c.y - 1., vP.x) * step(0., y) * step(y, 1.);
  float s = abs(fract((vP.x + vP.y) / 15. - time * 1.1 * live) - .5) * 15.; // linii oblice; curg cat timp canta refrenul
  float hatch = smoothstep(1.7, .8, s), border = smoothstep(2., .6, min(abs(vP.x - c.x), abs(vP.x - c.y)));
  float a = in_ * (hatch * mix(.30, .80, live) + mix(.05, .14, live) + border * .8) * show;
  vec3 col = mix(vec3(.28, .48, .86), vec3(.62, .80, 1.), live);
  float x = (t - at) * span, g = exp(-x * x / 16000.) * exp(-abs(y - .2) * 2.2) * (.14 + .4 * bass) * step(.0001, at) * smoothstep(-.2, .05, y) * smoothstep(1., .6, y);
  gl_FragColor = vec4(mix(col, vec3(.30, .52, 1.), step(a, g)), clamp(max(a, g), 0., 1.));
}`,
}

function heights(energy) {
  const values = new Float32Array(N)
  for (let i = 0; i < N; i++) { // media energiei pentru bucata fiecarei bare
    const a = Math.floor(i / N * energy.length), b = Math.max(a + 1, Math.floor((i + 1) / N * energy.length))
    let sum = 0
    for (let k = a; k < b; k++) sum += energy[k] ?? 0
    values[i] = sum / (b - a)
  }
  const low = Math.min(...values), top = Math.max(...values)
  for (let i = 0; i < N; i++) values[i] = 0.05 + 0.95 * ((values[i] - low) / (top - low || 1)) ** 1.25 // se vede diferenta dintre incet si tare
  return values
}
// Barele din ultimul cadru al videoului de trecere; din ele se formeaza piesa.
const FILM = heights(Array.from({ length: 200 }, (_, i) => 0.25 + 0.55 * Math.sin(i / 200 * Math.PI) ** 1.5 + 0.18 * Math.sin(i * 1.7) * Math.sin(i * 0.31)))

export function createWaves(canvas, song) {
  const { energy, duration, chorus } = song, values = heights(energy), tall = new Float32Array(N)

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
  const scene = new THREE.Scene(), group = new THREE.Group(), camera = new THREE.PerspectiveCamera(FOV, 1, 10, 20000)
  scene.add(group)
  const range = new THREE.Vector2(chorus ? chorus.start / duration : 2, chorus ? chorus.end / duration : 2)
  const shared = { at: { value: 0 }, bass: { value: 0 }, time: { value: 0 }, chorus: { value: range }, width: { value: 1 }, cell: { value: 1 }, span: { value: 1 }, high: { value: 1 }, live: { value: 0 }, intro: { value: 0 }, show: { value: 0 } }
  const grow = { value: 0 }, morph = { value: 1 }
  const back = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ ...BACK, uniforms: shared, transparent: true, depthWrite: false }))
  const bars = [1, -1].map((flip) => new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ ...BAR, uniforms: { ...shared, flip: { value: flip } }, transparent: true, side: flip > 0 ? THREE.FrontSide : THREE.BackSide })))
  for (const m of [back, ...bars]) { m.frustumCulled = false; group.add(m) }
  back.renderOrder = -1
  let max = 100

  function fit() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1, pad = (w - canvas.parentElement.clientWidth) / 2 // barele incep si se termina odata cu graficul
    const span = w - pad * 2, cell = span / N, width = cell * 0.66, floor = h * 0.2
    renderer.setSize(w, h, false)
    camera.aspect = w / h; camera.position.set(0, 0, h / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2))); camera.updateProjectionMatrix()
    group.position.y = floor - h / 2; group.rotation.x = 0.13
    max = h - floor - 12
    Object.assign(shared.width, { value: width }); shared.cell.value = cell; shared.span.value = span; shared.high.value = max
    for (const m of [...bars, back]) m.geometry.dispose()
    back.geometry = new THREE.PlaneGeometry(span + 300, max + floor).translate(0, (max - floor) / 2, 0); back.position.z = -width
    const g = new THREE.InstancedBufferGeometry().copy(new RoundedBoxGeometry(width, width * 2, width, 3, width * 0.3))
    g.instanceCount = N
    g.setAttribute('index', new THREE.InstancedBufferAttribute(Float32Array.from({ length: N }, (_, i) => i), 1))
    g.setAttribute('tall', new THREE.InstancedBufferAttribute(tall, 1).setUsage(THREE.DynamicDrawUsage))
    for (const m of bars) m.geometry = g
    renderer.render(scene, camera)
  }
  const watch = new ResizeObserver(fit)
  watch.observe(canvas); fit()

  return {
    grow(film) {
      if (film) { grow.value = 1; gsap.fromTo(morph, { value: 0 }, { value: 1, duration: 1.5, delay: 0.3, ease: 'power3.inOut', overwrite: true }) }
      else gsap.fromTo(grow, { value: 0 }, { value: 1, duration: 1.7, ease: 'power2.out', overwrite: true })
      gsap.fromTo(shared.show, { value: 0 }, { value: 1, duration: 0.9, delay: 0.9, overwrite: true })
    },
    /** Barele stau deja la locul lor; se vad cand pagina apare. */
    ready() { grow.value = 1; shared.show.value = 1 },
    /** Muta marcajele, in secunde. */
    mark(intro, from, to) { shared.intro.value = intro / duration; range.set(from / duration, to / duration) },
    draw({ at = 0, bass = 0, bins = null }) {
      const t = performance.now() / 1000, here = at * N, live = bins && at >= range.x && at < range.y ? 1 : 0
      shared.time.value = t % 1000; shared.at.value = at
      shared.bass.value += (bass - shared.bass.value) * 0.4; shared.live.value += (live - shared.live.value) * 0.08
      for (let i = 0; i < N; i++) {
        const late = Math.abs(i / N - 0.5) * 2, up = Math.min(1, Math.max(0, grow.value * 2 - late)), soft = 1 - (1 - up) ** 3 // cresc din mijloc spre margini
        const far = Math.abs(i + 0.5 - here), by = Math.exp(-((far / 9) ** 2)), sound = bins ? bins[2 + Math.floor(far * 5)] / 255 : 0
        const want = soft * max * Math.min(0.98, (FILM[i] + (values[i] - FILM[i]) * morph.value) * (0.74 + 0.02 * Math.sin(t * 1.3 + i * 0.3)) + (bins ? by * sound * 0.42 + shared.bass.value * 0.05 : 0))
        tall[i] += (want - tall[i]) * (up < 1 || morph.value < 1 ? 1 : 0.3)
      }
      bars[0].geometry.attributes.tall.needsUpdate = true
      renderer.render(scene, camera)
    },
    destroy() { watch.disconnect(); gsap.killTweensOf([grow, morph, shared.show]); bars[0].geometry.dispose(); back.geometry.dispose(); for (const m of [...bars, back]) m.material.dispose(); renderer.dispose() },
  }
}
