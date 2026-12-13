// Drumul luminii pe relief: ocoleste muntii si coboara prin vai, ca un rau intors. Drumurile spre mai multi oameni se unesc.
//   const find = makePaths(inaltimi, W, H, toWorld, judete)
//   const branches = find(startCell, [tinte])   // ramuri: [{ points: [[x, y, z], ...], along: [...], flow }], plus lungimea pana la fiecare tinta
const STEP = 4 // o celula de drum = 4 pixeli de relief

export function makePaths(high, W, H, toWorld, home = null) {
  const w = Math.floor(W / STEP), h = Math.floor(H / STEP), low = new Float32Array(w * h), rough = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0
      for (let j = 0; j < STEP; j++) for (let i = 0; i < STEP; i++) sum += high[(y * STEP + j) * W + x * STEP + i]
      low[y * w + x] = sum / STEP ** 2
      rough[y * w + x] = 0.75 + ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 + 1) % 1 * 0.7 // putina neregula, ca drumul sa nu fie drept la campie
      if (home && !home[(y * STEP + 2) * W + x * STEP + 2]) rough[y * w + x] *= 12 // nu iese din tara
    }
  }
  const near = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.41], [1, -1, 1.41], [-1, 1, 1.41], [-1, -1, 1.41]]
  const cost = new Float32Array(w * h), back = new Int32Array(w * h), done = new Uint8Array(w * h)
  const cellOf = (u, v) => Math.min(h - 1, Math.floor(v * h)) * w + Math.min(w - 1, Math.floor(u * w))

  function search(from, targets) { // Dijkstra; se opreste cand a gasit toate tintele
    cost.fill(Infinity); done.fill(0); back.fill(-1)
    const heap = [from], left = new Set(targets)
    cost[from] = 0
    const up = (i) => { while (i) { const p = (i - 1) >> 1; if (cost[heap[p]] <= cost[heap[i]]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p } }
    const down = () => { for (let i = 0; ;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && cost[heap[c]] < cost[heap[m]]) m = c; if (m === i) return; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m } }
    while (heap.length && left.size) {
      const c = heap[0], end = heap.pop()
      if (heap.length) { heap[0] = end; down() }
      if (done[c]) continue
      done[c] = 1; left.delete(c)
      const x = c % w, y = (c - x) / w
      for (const [dx, dy, long] of near) {
        const nx = x + dx, ny = y + dy, n = ny * w + nx
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || done[n]) continue
        const next = cost[c] + long * rough[n] * (1 + Math.abs(low[n] - low[c]) * 160 + low[n] * 14)
        if (next < cost[n]) { cost[n] = next; back[n] = c; heap.push(n); up(heap.length - 1) }
      }
    }
  }

  return function find([u, v], targets) {
    const from = cellOf(u, v), cells = targets.map(([a, b]) => cellOf(a, b))
    search(from, cells)
    const place = new Map(), along = new Map([[from, 0]]), flow = new Map(), branches = []
    place.set(from, [u, v])
    for (const cell of cells) for (let c = cell; c !== -1; c = back[c]) flow.set(c, (flow.get(c) ?? 0) + 1)
    cells.forEach((cell, k) => {
      const path = []
      let c = cell
      while (c !== -1 && !place.has(c)) { path.push(c); c = back[c] }
      if (!path.length || c === -1) return
      path.push(c); path.reverse() // de la ramura mai veche spre tinta
      let line = path.map((q, i) => (i ? [(q % w + 0.5) / w, (Math.floor(q / w) + 0.5) / h] : place.get(q)))
      line[line.length - 1] = targets[k]
      for (let pass = 0; pass < 5; pass++) line = line.map((p, i) => (i && i < line.length - 1 ? [0, 1].map((a) => p[a] * 0.4 + (line[i - 1][a] + line[i + 1][a]) * 0.3) : p))
      const points = [], far = [], flows = []
      let total = along.get(path[0]), last = null
      line.forEach((p, i) => {
        const prev = line[i - 1]
        for (let s = prev ? 1 : 3; s <= 3; s++) {
          const q = prev ? [0, 1].map((a) => prev[a] + (p[a] - prev[a]) * s / 3) : p, at = toWorld(q[0], q[1])
          if (last) total += Math.hypot(at[0] - last[0], at[2] - last[2])
          last = at; points.push(at); far.push(total); flows.push(flow.get(path[i]))
        }
        place.set(path[i], p)
        if (i) along.set(path[i], total)
      })
      branches.push({ points, along: far, flow: flows, to: k })
    })
    return { branches, length: cells.map((c) => along.get(c) ?? 0) }
  }
}
