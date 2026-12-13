// Sunetul piesei: un singur player pentru tot site-ul, cu basul si frecventele masurate in timp ce canta.
const el = new Audio()
el.preload = 'auto'
let context, analyser, volume, bins, stopping

function wake() { // browserul da voie la sunet abia dupa primul click sau prima tasta
  if (!context) {
    context = new AudioContext(); analyser = context.createAnalyser(); volume = context.createGain()
    analyser.fftSize = 1024; analyser.smoothingTimeConstant = 0.72; bins = new Uint8Array(analyser.frequencyBinCount)
    context.createMediaElementSource(el).connect(analyser); analyser.connect(volume); volume.connect(context.destination)
  }
  return context.resume()
}
function ramp(to, seconds) {
  const g = volume.gain, now = context.currentTime
  g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(to, now + seconds)
}

export const player = {
  el,
  load(url) { clearTimeout(stopping); el.pause(); if (url) { el.src = url; if (navigator.userActivation?.isActive) wake() } else el.removeAttribute('src'); el.load() },
  async play(fade = 0.15) { clearTimeout(stopping); wake(); ramp(1, fade); await el.play() },
  pause(fade = 0.15) { if (el.paused) return; ramp(0, fade); clearTimeout(stopping); stopping = setTimeout(() => el.pause(), fade * 1000) },
  seek(seconds) { el.currentTime = Math.max(0, seconds) },
  /** Ce se aude acum: { bass: 0–1, bins } sau liniste. */
  listen() {
    if (!analyser || el.paused) return { bass: 0, bins: null }
    analyser.getByteFrequencyData(bins)
    let sum = 0
    for (let i = 1; i < 6; i++) sum += bins[i]
    return { bass: Math.max(0, sum / 5 / 255 - 0.35) / 0.65, bins }
  },
}
