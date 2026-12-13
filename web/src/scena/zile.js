// Pentru harta cu cele 30 de zile: locul camerei si rezultatul simularii, zi cu zi.
export const ABOVE = { cam: { x: -0.35, z: 0.24, far: 13.8, pitch: 57, yaw: 0 } } // Romania de sus, in jumatatea de sus a ecranului
export const START = { cam: { x: 0, z: 0.5, far: 7.6, pitch: 42, yaw: 0 } } // primul cadru din telefon.mp4
export const STAGE = { cam: { x: 0, z: 0.08, far: 11.4, pitch: 54, yaw: 0 } } // ultimul cadru: harta in dreapta, telefonul in stanga
export const ROOM = { cam: { x: 0.28, z: -0.06, far: 12.7, pitch: 54, yaw: 0 } } // dupa video, harta se da putin la o parte, ca sa nu intre sub codul QR
export const CROWN = { cam: { x: 0, z: 0.1, far: 13.2, pitch: 50, yaw: 0 } } // ultima pagina: harta stinsa, in spatele telefonului din mijloc
export const ASIDE = 0.17
export const RISE = 0.205 // cu cat urca imaginea, ca sa ramana loc jos

/** Din raspunsul simularii: starea fiecarui om in fiecare zi, cati sunt in fiecare stare si cine cui a trimis-o. */
export function unpack({ states, shares }) {
  const days = states.map((s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)))
  const counts = days.map((d) => { const c = [0, 0, 0, 0]; for (const s of d) c[s]++; return c })
  const sent = Map.groupBy(shares, (s) => s[1]), byDay = Map.groupBy(shares, (s) => s[0])
  const final = days.at(-1), star = [...sent].sort((a, b) => b[1].length - a[1].length || final[b[0]] - final[a[0]])[0]?.[0]
  const source = new Map(shares.map((s) => [s[2], s[1]]))
  return { days, counts, sent, byDay, from: (i) => source.get(i), star: star ?? Math.max(0, final.findIndex((s) => s > 0)) }
}
