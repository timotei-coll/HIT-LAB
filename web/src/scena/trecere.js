// O trecere filmata intre doua pagini. Daca videoul lipseste sau se blocheaza, mergem direct mai departe.
//   const pass = createPass('/trecere/sunet.mp4'); await pass.play(acoperit); pass.skip()   // acoperit() = videoul tine tot ecranul, ce e dedesubt se poate opri
// reveal = cu cate secunde inainte de final apare pagina noua, pe sub video; soft = apare si dispare mai lent; muted = fara sunet

export function createPass(src, { reveal = 0.45, soft = false, muted = false } = {}) {
  const video = Object.assign(document.createElement('video'), { src, volume: 0.7, muted, playsInline: true, preload: 'auto', className: soft ? 'trecere moale' : 'trecere' })
  video.setAttribute('aria-hidden', 'true')
  const sign = Object.assign(document.createElement('span'), { className: 'semn-ai pe-video', textContent: 'Video generat cu AI' }) // cerut de regulament
  document.body.append(video, sign)
  const show = (on) => { video.classList.toggle('on', on); sign.classList.toggle('on', on) }
  let finish = null
  return {
    get running() { return !!finish },
    skip() { finish?.() },
    play(onCover) {
      if (video.error || video.readyState < 3 || matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve(false)
      return new Promise((resolve) => {
        let timer, stuck, cover
        finish = () => {
          finish = null; clearInterval(timer); clearTimeout(stuck); clearTimeout(cover); show(false); resolve(true)
          setTimeout(() => { if (!finish) { video.pause(); video.currentTime = 0 } }, 1200)
        }
        video.currentTime = 0
        video.play().catch(() => { video.muted = true; return video.play() }).then(() => { if (finish) { show(true); cover = setTimeout(onCover, soft ? 750 : 330) } }, () => finish?.())
        timer = setInterval(() => { if (video.currentTime >= video.duration - reveal || video.ended || video.error) finish?.() }, 30)
        stuck = setTimeout(() => finish?.(), video.duration * 1000 + 1500)
      })
    },
    destroy() { finish?.(); video.remove(); sign.remove() },
  }
}
