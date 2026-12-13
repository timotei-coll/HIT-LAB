// Tot ce se deseneaza pe placa video pentru harta 3D.
const LIFT = /* glsl */`
uniform float lift[43]; uniform float glow[43]; uniform float only[43]; uniform sampler2D ids;
vec3 around(vec2 uv) { // ridicarea, lumina si alegerea judetului, cu trecere lina la margine
  vec2 s = vec2(textureSize(ids, 0)), p = uv * s - .5, f = fract(p); ivec2 i = ivec2(floor(p)), m = ivec2(s) - 1; vec3 sum = vec3(0.);
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
    int id = int(texelFetch(ids, clamp(i + ivec2(x, y), ivec2(0), m), 0).r * 255. + .5);
    sum += vec3(lift[id], glow[id], id == 0 ? 0. : only[id]) * (x == 1 ? f.x : 1. - f.x) * (y == 1 ? f.y : 1. - f.y);
  }
  return sum;
}`
const NOISE = /* glsl */`
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float fbm(vec2 p) { return noise(p) * .5 + noise(p * 2.03 + 7.) * .27 + noise(p * 4.1 + 3.) * .15 + noise(p * 8.3) * .08; }`
const HAZE = 'vec3(.0022, .0042, .0115)'

export const TERRAIN = {
  vertexShader: LIFT + /* glsl */`
varying vec2 vUv; varying vec3 vAt; varying vec3 vC; varying float vH;
void main() {
  vUv = uv; vC = around(uv); vH = position.y;
  vec3 p = position; p.y += vC.x;
  vAt = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
  fragmentShader: LIFT + NOISE + /* glsl */`
uniform sampler2D relief, borders, cities; uniform float time, dim, focus, dawn;
varying vec2 vUv; varying vec3 vAt; varying vec3 vC; varying float vH;
void main() {
  vec3 q = texture2D(relief, vUv).xyz * 2. - 1., n = normalize(vec3(q.x * .72, q.z, q.y * .72)), b = texture2D(borders, vUv).rgb, c = around(vUv);
  float home = smoothstep(.3, .75, b.b), meters = vH / (.34 * .62) * 2544., far = length(cameraPosition - vAt);
  vec3 eye = normalize(cameraPosition - vAt), moon = normalize(vec3(-.62, .42, -.5)), fill = normalize(vec3(.5, .5, .6));
  float wild = fbm(vUv * vec2(150., 106.));
  // sol, padure, stanca, zapada
  vec3 soil = mix(vec3(.030, .040, .058), vec3(.018, .034, .042), smoothstep(250., 900., meters));
  soil = mix(soil, vec3(.07, .085, .115), smoothstep(1300., 1800., meters + wild * 300.));
  soil = mix(soil, vec3(.42, .5, .64), smoothstep(1650., 2150., meters + wild * 420.) * smoothstep(.45, .8, n.y));
  soil *= .78 + wild * .5;
  float lit = pow(max(dot(n, moon), 0.), 1.9) * 4.6 + max(dot(n, fill), 0.) * .28 + .12;
  vec3 col = soil * lit * vec3(.78, .95, 1.35);
  // marea: luna se intinde pe valuri
  float sea = smoothstep(.0006, .0, vH) * step(.62, vUv.x);
  vec2 w = vAt.xz * 46. + time * .18; vec3 wave = normalize(vec3(noise(w) - .5, 5., noise(w + 31.) - .5));
  col = mix(col, vec3(.006, .014, .030) + vec3(.35, .5, .8) * pow(max(dot(reflect(-moon, wave), eye), 0.), 22.) * .5, sea);
  // ceata din vai
  float mist = smoothstep(.42, .8, fbm(vUv * vec2(17., 12.) + vec2(time * .006, time * .002))) * smoothstep(900., 150., meters) * (1. - sea);
  col += vec3(.035, .055, .1) * mist * .5;
  // orasele
  float town = texture2D(cities, vUv).r; town = .62 * (1. - exp(-town * 1.6)); float street = .55 + .9 * noise(vUv * vec2(1500., 1060.));
  vec3 warm = mix(vec3(1., .42, .13), vec3(1., .74, .42), smoothstep(.25, .9, town));
  float chosen = mix(1., c.z, focus);
  col *= mix(.13, .72, home) * mix(1., .25 + .75 * c.z, focus * home);
  col += warm * pow(town, 1.15) * street * .75 * home * chosen * dim;
  // margini
  float near = smoothstep(12., 2., far);
  col += vec3(.30, .42, .75) * b.r * (.10 + .10 * near) * home * (.4 + .6 * chosen);
  col += vec3(1., .36, .58) * b.g * .30;
  col += vec3(1., .55, .2) * c.y * (.022 + b.r * .34) * home;
  // peretii judetelor ridicate prind lumina
  col += vec3(1., .6, .28) * clamp(length(vec2(dFdx(vC.x), dFdy(vC.x))) * 55., 0., .7) * home * .5;
  float front = dawn * 6. - length(vAt.xz); col = mix(${HAZE}, col, smoothstep(-.2, 1.6, front)); col += warm * exp(-pow((front - .25) * 3.2, 2.)) * .05 * home * (1. - dawn);
  float rim = min(min(vUv.x, 1. - vUv.x), min(vUv.y, 1. - vUv.y));
  float air = 1. - exp(-pow(max(far - 4., 0.) * .085, 2.));
  col = mix(col, ${HAZE}, clamp(max(air, 1. - smoothstep(.0, .16, rim)), 0., 1.));
  gl_FragColor = vec4(col, 1.);
}`,
}

export const SKY = {
  vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.); }',
  fragmentShader: NOISE + /* glsl */`
uniform float time; varying vec3 vP;
void main() {
  vec3 d = normalize(vP); vec2 s = vec2(atan(d.z, d.x) * 90., asin(d.y) * 110.), i = floor(s);
  float star = step(.985, hash(i)) * smoothstep(.22, .0, length(fract(s) - .5)) * (.5 + .5 * sin(time * 1.5 + hash(i + 9.) * 40.));
  vec3 col = mix(${HAZE}, vec3(.002, .003, .008), smoothstep(.0, .45, d.y));
  gl_FragColor = vec4(col + star * .55 * smoothstep(.03, .25, d.y), 1.);
}`,
}

export const LIGHTS = {
  vertexShader: /* glsl */`
attribute float county, dice, state, since, thin; uniform float vivid, time, dim, focus, dawn; uniform vec2 size; uniform float lift[43]; uniform float only[43]; uniform vec3 colors[4];
varying vec3 vCol; varying float vHot;
void main() {
  int id = int(county + .5); vec3 p = position; p.y += lift[id];
  vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v;
  float age = time - since, on = abs(state + 1.) < .5 ? 0. : smoothstep(0., .25, age), flash = state < .5 ? 0. : exp(-max(age, 0.) * 2.2) * step(0., age);
  float twinkle = .84 + .16 * sin(time * (1. + dice * 1.6) + dice * 60.), big = pow(dice, 7.);
  vec3 asleep = mix(vec3(1., .55, .22), vec3(1., .84, .62), dice) * (.34 + .9 * big) * twinkle * thin * dim;
  vec3 c = state < -1.5 ? asleep * .07 : state < -.5 ? asleep : pow(colors[int(state + .5)], vec3(1. + (state < .5 ? 0. : .75) * vivid)) * (state < .5 ? .38 - .14 * vivid : mix(1.9, .95, vivid) + flash * mix(3., 1.2, vivid));
  float pick = mix(1., only[id], focus);
  vCol = mix(asleep, c, on) * mix(.12, 1., pick); vHot = on * step(.5, state);
  float s = (.0125 + .014 * big + (.011 + .012 * vivid) * vHot + .035 * flash) * size.y / -v.z * 1.75;
  float front = dawn * 6. - length(position.xz) - dice * .5, fresh = (1. - dawn) * exp(-pow(max(front, 0.) * 1.6, 2.)); vCol *= smoothstep(0., .15, front) * (1. + fresh * 3.); s *= 1. + fresh * 1.3;
  gl_PointSize = clamp(max(s, vHot * (7. + 5. * vivid + 22. * flash) * size.y / 1080.), 1.6, 64.);
  vCol *= clamp(s / 1.6, .35, 1.);
}`,
  fragmentShader: /* glsl */`
uniform float vivid; varying vec3 vCol; varying float vHot;
void main() {
  float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard;
  float core = smoothstep(.42, .0, r), halo = pow(1. - r, 2.6);
  gl_FragColor = vec4(vCol * (core * 1.15 + halo * .5) + vec3(1.) * core * core * vHot * .5 * (1. - vivid), 1.);
}`,
}

export const RIVER = { // lumina curge pe pamant; `when` e clipa in care ajunge in fiecare loc
  vertexShader: /* glsl */`
attribute vec3 ahead; attribute vec3 info; uniform vec2 size; uniform float fade, wide; varying float vSide, vWhen, vFlow;
void main() {
  vSide = info.x; vWhen = info.y; vFlow = info.z;
  vec3 p = position, q = ahead; p.y += .012; q.y += .012;
  vec4 a = projectionMatrix * viewMatrix * vec4(p, 1.), b = projectionMatrix * viewMatrix * vec4(q, 1.);
  vec2 d = normalize((b.xy / b.w - a.xy / a.w) * size + 1e-5), n = vec2(-d.y, d.x);
  a.xy += n * info.x * wide * (2.5 + 1.1 * sqrt(info.z)) * size.y / 1080. / size * 2. * a.w;
  gl_Position = a;
}`,
  fragmentShader: /* glsl */`
uniform float time, fade, level; uniform vec3 color; varying float vSide, vWhen, vFlow;
void main() {
  float age = time - vWhen; if (age < 0.) discard;
  float line = exp(-vSide * vSide * 16.), soft = exp(-vSide * vSide * 3.4) * max(1. - abs(vSide), 0.) * .3;
  float head = exp(-age * 5.5), rest = .20 + .05 * sqrt(max(vFlow, 1.)) + .4 * exp(-age * .9);
  float run = .5 + .5 * sin(vWhen * 9. - time * 5.); // curge mai departe, incet
  gl_FragColor = vec4((color * (line + soft) * (head * 1.0 + rest * (.55 + .5 * run + .7 * level)) + vec3(1., .93, .8) * line * head * head * .7) * fade, 1.);
}`,
}

export const HALO = { // omul din sala: o lumina aurie mai mare
  vertexShader: /* glsl */`
attribute float since; uniform float time; uniform vec2 size; varying float vAge;
void main() { vec3 p = position; p.y += .01; vAge = time - since; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_PointSize = 74. * size.y / 1080. * (1. + .09 * sin(time * 2.1 + position.x * 9.) + .5 * exp(-max(vAge, 0.) * 2.)); }`,
  fragmentShader: /* glsl */`
uniform vec3 color; varying float vAge;
void main() { float r = length(gl_PointCoord - .5) * 2.; if (r > 1. || vAge < 0.) discard; float a = smoothstep(0., .5, vAge); gl_FragColor = vec4((vec3(1., .95, .86) * smoothstep(.17, .05, r) * 1.6 + color * (pow(1. - r, 3.) * .75 + exp(-pow((r - .42) * 22., 2.)) * .35)) * a, 1.); }`,
}

export const FINAL = { // expunere, contrast, margini intunecate, granulatie fina
  uniforms: { tDiffuse: { value: null }, time: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: NOISE + /* glsl */`
uniform sampler2D tDiffuse; uniform float time; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb * 1.35;
  c = clamp((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0., 1.);
  c = pow(c, vec3(1. / 2.2));
  c *= 1. - .42 * smoothstep(.42, .95, length((vUv - .5) * vec2(1.15, 1.)));
  c += (hash(vUv * 1931. + time) - .5) * .022;
  gl_FragColor = vec4(c, 1.);
}`,
}
