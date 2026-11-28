// The underwater reef scene as one SVG document. Pure: same fill in, same picture out.
// fill = how full the conversation's context window is, 0..100 (null = not measured yet).
// The reef grows as the window fills: small coral buds at first, then branching coral, sea fans
// and anemones reaching up, more fish schooling through, a sea turtle drifting by past halfway,
// and near the top a whale passes far off in the blue (time to compact soon). Motion is slow on
// purpose: a backdrop to work in front of, never a show competing with the chat.

const W = 1600
const H = 1000
const FLOOR = 880

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const f1 = (n: number) => n.toFixed(1)
const f2 = (n: number) => n.toFixed(2)

function sandY(x: number) {
  return FLOOR + Math.sin(x / 210) * 16 + Math.sin(x / 77 + 0.8) * 6
}

// Branching coral: a recursive fork, height scaled by growth g (0..1).
function branch(x: number, y: number, len: number, ang: number, depth: number, col: string, r: () => number): string {
  if (depth === 0 || len < 6) return ''
  const x2 = x + Math.cos(ang) * len
  const y2 = y + Math.sin(ang) * len
  let s = `<path d="M${f1(x)} ${f1(y)} L${f1(x2)} ${f1(y2)}" stroke="${col}" stroke-width="${f1(Math.max(2.2, depth * 2.6))}" stroke-linecap="round"/>`
  const spread = 0.38 + r() * 0.25
  s += branch(x2, y2, len * (0.68 + r() * 0.12), ang - spread, depth - 1, col, r)
  s += branch(x2, y2, len * (0.68 + r() * 0.12), ang + spread, depth - 1, col, r)
  if (depth <= 2) s += `<circle cx="${f1(x2)}" cy="${f1(y2)}" r="${f1(2.6 + depth)}" fill="${col}"/>`
  return s
}

function seaFan(x: number, y: number, g: number, col: string) {
  const h = 60 + g * 150
  const w = 50 + g * 90
  let veins = ''
  for (let i = -4; i <= 4; i++) {
    veins += `<path d="M${x} ${y} Q${f1(x + i * w * 0.08)} ${f1(y - h * 0.5)} ${f1(x + i * w * 0.12)} ${f1(y - h)}" stroke="${col}" stroke-width="2" fill="none" opacity="0.85"/>`
  }
  return `<g><animateTransform attributeName="transform" type="rotate" values="-2 ${x} ${y};2 ${x} ${y};-2 ${x} ${y}" dur="9s" repeatCount="indefinite"/>
<path d="M${x} ${y} C${f1(x - w)} ${f1(y - h * 0.55)} ${f1(x - w * 0.6)} ${f1(y - h)} ${x} ${f1(y - h)} C${f1(x + w * 0.6)} ${f1(y - h)} ${f1(x + w)} ${f1(y - h * 0.55)} ${x} ${y}Z" fill="${col}" opacity="0.35"/>${veins}</g>`
}

function brain(x: number, y: number, g: number) {
  const rx = 34 + g * 46
  const ry = 22 + g * 30
  let grooves = ''
  for (let i = 1; i < 5; i++) {
    grooves += `<path d="M${f1(x - rx * 0.85)} ${f1(y - ry * i * 0.2)} Q${f1(x)} ${f1(y - ry * i * 0.2 - 10)} ${f1(x + rx * 0.85)} ${f1(y - ry * i * 0.2)}" stroke="#b98a3e" stroke-width="2.5" fill="none" opacity="0.7"/>`
  }
  return `<ellipse cx="${x}" cy="${f1(y - ry * 0.55)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="#e6b35c"/>${grooves}`
}

function anemone(x: number, y: number, g: number, col: string) {
  const n = 9
  const h = 26 + g * 46
  let t = ''
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.24
    const ex = x + Math.cos(a) * h
    const ey = y - 10 + Math.sin(a) * h
    t += `<path d="M${x} ${y - 10} Q${f1((x + ex) / 2 + 6)} ${f1((y + ey) / 2)} ${f1(ex)} ${f1(ey)}" stroke="${col}" stroke-width="5" stroke-linecap="round" fill="none"><animate attributeName="stroke-width" values="5;6.5;5" dur="${f1(5 + i * 0.4)}s" repeatCount="indefinite"/></path>`
  }
  return `${t}<ellipse cx="${x}" cy="${y - 6}" rx="16" ry="9" fill="#a8466b"/>`
}

function fish(i: number, r: () => number, depthTop: number, depthBot: number) {
  const palette = ['#ffb347', '#ffd54a', '#ff7b9c', '#6fd3ff', '#9b8cff', '#ffffff', '#ff8a3d']
  const col = palette[Math.floor(r() * palette.length)]!
  const y = depthTop + r() * (depthBot - depthTop)
  const s = 0.5 + r() * 0.8
  const dir = r() < 0.5 ? 1 : -1
  const dur = 40 + r() * 50
  const begin = -r() * dur
  const from = dir > 0 ? -80 : W + 80
  const to = dir > 0 ? W + 80 : -80
  const body = `<g transform="scale(${dir} 1) scale(${f2(s)})"><ellipse cx="0" cy="0" rx="22" ry="10" fill="${col}"/><path d="M-18 0 L-34 -10 L-34 10Z" fill="${col}"/><circle cx="12" cy="-2" r="2.2" fill="#0b2233"/></g>`
  return `<g opacity="0.92"><animateTransform attributeName="transform" type="translate" values="${from} ${f1(y)};${to} ${f1(y + (r() - 0.5) * 60)}" dur="${f1(dur)}s" begin="${f1(begin)}s" repeatCount="indefinite"/>${body}</g>`
}

export function reefSvg(fill: number | null): string {
  const f = Math.max(0, Math.min(100, fill ?? 0))
  const k = f / 100
  const g = 0.22 + 0.78 * k // the reef's growth
  const r = rng(11262026)

  // light shafts from the surface, slowly breathing
  const rays: string[] = []
  for (let i = 0; i < 6; i++) {
    const x = 120 + i * 260 + r() * 80
    const w = 60 + r() * 90
    rays.push(`<path d="M${f1(x)} 0 L${f1(x + w)} 0 L${f1(x + w * 2.6)} ${H} L${f1(x + w * 1.2)} ${H}Z" fill="#bff1ff" opacity="0.06"><animate attributeName="opacity" values="0.03;0.09;0.03" dur="${f1(9 + r() * 7)}s" begin="${f1(r() * 5)}s" repeatCount="indefinite"/></path>`)
  }

  // the reef along the floor, left to right
  const coral: string[] = []
  const colors = ['#ff7f6e', '#8e5bd6', '#ffa64d', '#3ec7b5', '#ff5f8f']
  const spots = [90, 240, 380, 520, 700, 860, 1010, 1150, 1300, 1460]
  spots.forEach((x, i) => {
    const y = sandY(x) + 4
    const kind = i % 4
    const col = colors[i % colors.length]!
    if (kind === 0) coral.push(branch(x, y, 38 + g * 62, -Math.PI / 2, 4 + Math.round(g * 2), col, r))
    else if (kind === 1) coral.push(seaFan(x, y, g, col))
    else if (kind === 2) coral.push(brain(x, y, g))
    else coral.push(anemone(x, y, g, '#ff9fc0'))
  })

  // more fish as the window fills; a few hang near the reef, the rest school higher up
  const nFish = 5 + Math.round(k * 26)
  const fishes: string[] = []
  for (let i = 0; i < nFish; i++) fishes.push(fish(i, r, i % 3 === 0 ? 640 : 180, i % 3 === 0 ? 820 : 600))

  const bubbles: string[] = []
  for (let i = 0; i < 18; i++) {
    const x = r() * W
    const s = 2 + r() * 5
    const d = 14 + r() * 16
    bubbles.push(`<circle cx="${f1(x)}" cy="${H}" r="${f1(s)}" fill="none" stroke="#e6fbff" stroke-width="1.4" opacity="0.5"><animate attributeName="cy" values="${H};-20" dur="${f1(d)}s" begin="${f1(-r() * d)}s" repeatCount="indefinite"/></circle>`)
  }

  const turtle = f >= 40
    ? `<g opacity="0.95"><animateTransform attributeName="transform" type="translate" values="-160 330;${W + 160} 290" dur="140s" begin="-40s" repeatCount="indefinite"/>
<ellipse cx="0" cy="0" rx="46" ry="30" fill="#5e8f4e"/><ellipse cx="0" cy="-2" rx="36" ry="22" fill="#7aa85e"/>
<path d="M-14 -16 L0 -6 L14 -16 M-20 4 L0 -6 L20 4" stroke="#5e8f4e" stroke-width="2.5" fill="none"/>
<ellipse cx="52" cy="-4" rx="14" ry="10" fill="#8fbf7a"/><circle cx="58" cy="-7" r="2" fill="#10261a"/>
<path d="M18 22 Q36 40 54 30 Q38 24 26 16Z" fill="#8fbf7a"><animateTransform attributeName="transform" type="rotate" values="-8 18 22;10 18 22;-8 18 22" dur="4s" repeatCount="indefinite"/></path>
<path d="M18 -22 Q38 -44 56 -34 Q38 -26 26 -16Z" fill="#8fbf7a"><animateTransform attributeName="transform" type="rotate" values="8 18 -22;-10 18 -22;8 18 -22" dur="4s" repeatCount="indefinite"/></path></g>`
    : ''

  const whale = f >= 75
    ? `<g opacity="0.28"><animateTransform attributeName="transform" type="translate" values="${W + 400} 150;-500 190" dur="220s" repeatCount="indefinite"/>
<path d="M0 0 C60 -60 260 -60 360 -10 C390 6 400 20 380 30 C300 60 120 70 30 40 C-10 28 -20 14 0 0Z" fill="#0d4a6e"/>
<path d="M360 -6 L430 -44 L420 6 L440 46 Z" fill="#0d4a6e"/></g>`
    : ''

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice">
<defs>
<linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b9cc6"/><stop offset="0.45" stop-color="#11618a"/><stop offset="1" stop-color="#06283f"/></linearGradient>
<linearGradient id="sand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9c08c"/><stop offset="1" stop-color="#9d7f52"/></linearGradient>
<radialGradient id="vignette" cx="0.5" cy="0.45" r="0.8"><stop offset="0.6" stop-color="#021422" stop-opacity="0"/><stop offset="1" stop-color="#021422" stop-opacity="0.55"/></radialGradient>
</defs>
<rect width="${W}" height="${H}" fill="url(#water)"/>
${rays.join('')}
${whale}
${bubbles.join('')}
${fishes.slice(0, Math.ceil(nFish / 2)).join('')}
${turtle}
<path d="M0 ${H} L0 ${f1(sandY(0))} ${Array.from({ length: 81 }, (_, i) => `L${i * 20} ${f1(sandY(i * 20))}`).join(' ')} L${W} ${H}Z" fill="url(#sand)"/>
${coral.join('')}
${fishes.slice(Math.ceil(nFish / 2)).join('')}
<rect width="${W}" height="${H}" fill="url(#vignette)"/>
</svg>`
}
