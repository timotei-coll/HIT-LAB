// Inceputul: videoul de intrare, tara 3D cu intrebarea, apoi cutia pentru piesa. Adresa: /scena.html (sau /scena.html#piesa, fara video).
import '@fontsource-variable/space-grotesk'
import { createRoot } from 'react-dom/client'
import { createTara } from '../tara/tara.js'
import './intro.css'
import { playIntro } from './intro.js'
import Scena from './Scena.jsx'
import './scena.css'

const root = document.getElementById('root')

async function start() {
  const answer = await fetch('/api/population?seed=42')
  if (!answer.ok) throw new Error('Serverul nu răspunde. Verifică dacă e pornit, apoi reîncarcă pagina.')
  const population = await answer.json()
  const direct = location.hash === '#piesa'
  const tara = await createTara(document.getElementById('tara'), population, { dark: !direct })
  if (import.meta.env.DEV) window.tara = tara

  const show = (first) => createRoot(root).render(<Scena tara={tara} first={first} />)
  if (!direct) tara.view({ cam: { x: 0, z: 0.1, far: 12.5, pitch: 80 } }, 0)
  const intro = playIntro(document.body, {
    onLight() { tara.resume(); tara.dawn(4.2); tara.view('tara', 5) },
    onEnd() { show('tara') },
  })
  if (direct) { intro.skip(); show('piesa') } else tara.pause() // sub video harta nu se vede, deci nu o desenam
}

start().catch((error) => {
  console.error(error)
  root.innerHTML = '<main class="cazut"><h1>Harta 3D nu a pornit</h1><p></p><a href="/">Deschide varianta simplă</a></main>'
  root.querySelector('p').textContent = error.message
})
