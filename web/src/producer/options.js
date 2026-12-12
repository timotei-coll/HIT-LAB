// Codurile sunt cele din API.md, secțiunea „Coduri permise”.
export const GENRES = {
  pop: 'Pop', trap: 'Trap și hip-hop', manele: 'Manele', dance: 'Dance', rock: 'Rock', populara: 'Populară', other: 'Altele',
}

export const MOODS = {
  happy: 'veselă', sad: 'tristă', party: 'de petrecere', romantic: 'romantică', aggressive: 'agresivă', calm: 'calmă',
}

export const PLATFORMS = { spotify: 'Spotify', youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram' }

export const AGE_FROM = [13, 16, 25, 35, 45, 55, 65]
export const AGE_TO = [15, 24, 34, 44, 54, 64, 120]

export const COUNTIES = {
  AB: 'Alba', AR: 'Arad', AG: 'Argeș', BC: 'Bacău', BH: 'Bihor', BN: 'Bistrița-Năsăud', BT: 'Botoșani', BR: 'Brăila',
  BV: 'Brașov', B: 'București', BZ: 'Buzău', CL: 'Călărași', CS: 'Caraș-Severin', CJ: 'Cluj', CT: 'Constanța',
  CV: 'Covasna', DB: 'Dâmbovița', DJ: 'Dolj', GL: 'Galați', GR: 'Giurgiu', GJ: 'Gorj', HR: 'Harghita', HD: 'Hunedoara',
  IL: 'Ialomița', IS: 'Iași', IF: 'Ilfov', MM: 'Maramureș', MH: 'Mehedinți', MS: 'Mureș', NT: 'Neamț', OT: 'Olt',
  PH: 'Prahova', SJ: 'Sălaj', SM: 'Satu Mare', SB: 'Sibiu', SV: 'Suceava', TR: 'Teleorman', TM: 'Timiș', TL: 'Tulcea',
  VL: 'Vâlcea', VS: 'Vaslui', VN: 'Vrancea',
}

export const EVERYONE = { age_min: 13, age_max: 120, counties: [], genres: [], platforms: [] }

export function clock(seconds) {
  const s = Math.floor(seconds)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function describeTarget(target) {
  const { age_min: from, age_max: to } = target
  const names = (codes, labels) => codes.map((c) => labels[c]).join(', ')
  const parts = []
  if (from > 13 || to < 120) parts.push(to === 120 ? `peste ${from} ani` : `${from}–${to} ani`)
  if (target.counties.length) parts.push(names(target.counties, COUNTIES))
  if (target.genres.length) parts.push(`ascultă ${names(target.genres, GENRES).toLowerCase()}`)
  if (target.platforms.length) parts.push(`pe ${names(target.platforms, PLATFORMS)}`)
  return parts.length ? parts.join('; ') : 'toată lumea'
}
