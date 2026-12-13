// Intrarea: videoul echipei, decupat in jurul numelui. La sfarsit numele ramane exact pe locul lui, iar in spate se aprinde tara.
//   const intro = playIntro(element, { onLight, onEnd })   // onLight: acum se aprinde tara; onEnd: numele a ajuns in colt
//   intro.skip()   // fara video, doar numele in colt
// Porneste la primul click sau tasta, ca browserul sa dea voie la sunet. Escape sare la final.
const END = 4.1 // aici se termina sunetul din video
const WIDE = [1080, 810], TALL = [1080, 1920], NAME = 318 // in pixelii videoului: marimea decupajului si latimea numelui
const make = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e }

export function playIntro(root, { onLight = () => {}, onEnd = () => {} } = {}) {
  const box = make('div', 'intro'), video = make('video', ''), wait = make('div', 'wait'), logo = make('div', 'logo', 'HIT-LAB')
  const tall = innerHeight > innerWidth
  Object.assign(video, { src: tall ? '/intrare/intrare-inalt.mp4' : '/intrare/intrare.mp4', preload: 'auto', playsInline: true })
  box.append(video, make('div', 'shade'), wait, logo)
  root.append(box)

  function place() { // numele nostru, exact peste cel din ultimul cadru
    const [w, h] = tall ? TALL : WIDE, scale = Math.max(innerWidth / w, innerHeight / h)
    logo.style.setProperty('--size', '100px')
    logo.style.setProperty('--size', `${100 * NAME * scale / logo.offsetWidth}px`)
  }
  place()

  let state = 'wait', timer
  function light() {
    if (state === 'done') return
    state = 'done'; clearInterval(timer); removeEventListener('keydown', key); removeEventListener('resize', place)
    place(); box.classList.add('end'); onLight()
    setTimeout(() => { box.classList.add('corner'); onEnd() }, 2300)
    setTimeout(() => { video.pause(); video.remove() }, 1500)
  }
  function go() {
    if (state !== 'wait') return
    state = 'play'; box.classList.add('play')
    video.play().catch(() => { video.muted = true; return video.play() }).catch(light) // daca videoul nu merge, trecem direct la harta
    timer = setInterval(() => { if (video.currentTime >= END || video.ended || video.error) light() }, 30)
  }
  const key = (e) => {
    if (e.key === 'Escape' && state === 'play') light()
    else if (!e.repeat && !['F11', 'F5', 'F12', 'Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) { e.preventDefault(); go() }
  }
  box.addEventListener('click', go); addEventListener('keydown', key); addEventListener('resize', place)
  return {
    box,
    skip() { state = 'done'; removeEventListener('keydown', key); video.remove(); box.classList.add('end', 'corner') },
  }
}
