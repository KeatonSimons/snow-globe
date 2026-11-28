// The snow-globe scene as one SVG document. Pure: same fill in, same picture out.
// fill = how full the conversation's context window is, 0..100 (null = not measured yet).
// The snow on the ground rises with it; a snowman builds himself as it climbs.

const W = 1600
const H = 1000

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

// The ground snow's top edge at x, for a drift whose mean top sits at y.
function driftY(x: number, y: number) {
  return y + Math.sin(x / 170) * 14 + Math.sin(x / 61 + 1.3) * 6
}

function driftPath(y: number) {
  let d = `M0 ${H} L0 ${f1(driftY(0, y))}`
  for (let x = 20; x <= W; x += 20) d += ` L${x} ${f1(driftY(x, y))}`
  return `${d} L${W} ${H} Z`
}

function driftEdge(y: number) {
  let d = `M0 ${f1(driftY(0, y))}`
  for (let x = 20; x <= W; x += 20) d += ` L${x} ${f1(driftY(x, y))}`
  return d
}

function pine(x: number, base: number, s: number) {
  const g = '#2f6b6e'
  const cap = '#eef5ff'
  return `<g transform="translate(${x} ${base}) scale(${s})">
<rect x="-6" y="-14" width="12" height="16" rx="3" fill="#6b4a3a"/>
<path d="M0 -150 Q8 -150 60 -60 Q64 -50 52 -50 L-52 -50 Q-64 -50 -60 -60 Q-8 -150 0 -150Z" fill="${g}"/>
<path d="M0 -110 Q10 -110 74 -22 Q78 -12 64 -12 L-64 -12 Q-78 -12 -74 -22 Q-10 -110 0 -110Z" fill="${g}"/>
<path d="M0 -150 Q8 -150 30 -112 Q14 -104 0 -112 Q-14 -104 -30 -112 Q-8 -150 0 -150Z" fill="${cap}"/>
<path d="M-50 -62 Q-20 -54 0 -62 Q22 -54 50 -62 Q40 -70 0 -72 Q-40 -70 -50 -62Z" fill="${cap}" opacity="0.9"/>
</g>`
}

function cabin(x: number, base: number) {
  return `<g transform="translate(${x} ${base})">
<rect x="-90" y="-120" width="180" height="120" rx="10" fill="#9a5b45"/>
<rect x="44" y="-196" width="26" height="60" rx="4" fill="#7d4636"/>
<circle cx="60" cy="-214" r="10" fill="#dfe8f7" opacity="0.55"><animate attributeName="cy" values="-214;-262" dur="5s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.55;0" dur="5s" repeatCount="indefinite"/></circle>
<circle cx="64" cy="-230" r="13" fill="#dfe8f7" opacity="0.4"><animate attributeName="cy" values="-226;-290" dur="5s" begin="2.5s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.45;0" dur="5s" begin="2.5s" repeatCount="indefinite"/></circle>
<path d="M-112 -112 L0 -200 L112 -112 Q116 -104 104 -104 L-104 -104 Q-116 -104 -112 -112Z" fill="#f4f8ff"/>
<rect x="-56" y="-80" width="44" height="40" rx="6" fill="#ffd27a"/>
<rect x="-56" y="-80" width="44" height="40" rx="6" fill="#ffb84d" opacity="0.5"><animate attributeName="opacity" values="0.5;0.15;0.5" dur="4s" repeatCount="indefinite"/></rect>
<path d="M-34 -80 V-40 M-56 -60 H-12" stroke="#9a5b45" stroke-width="4"/>
<rect x="18" y="-70" width="44" height="70" rx="8" fill="#6d3a2c"/>
<circle cx="52" cy="-34" r="4" fill="#ffd27a"/>
<circle cx="-34" cy="-60" r="70" fill="url(#glow)"/>
</g>`
}

// The snowman builds as the window fills: body 40%, middle 60%, head 75%, hat + scarf 90%.
function snowman(x: number, ground: number, fill: number) {
  if (fill < 40) return ''
  const parts: string[] = []
  const snow = '#ffffff'
  const shade = '#dbe7f7'
  parts.push(`<ellipse cx="0" cy="-4" rx="70" ry="12" fill="${shade}" opacity="0.7"/>`)
  parts.push(`<circle cx="0" cy="-56" r="58" fill="${snow}"/><path d="M-50 -30 A58 58 0 0 0 50 -30" fill="none" stroke="${shade}" stroke-width="8" opacity="0.7"/>`)
  if (fill >= 60) {
    parts.push(`<circle cx="0" cy="-140" r="42" fill="${snow}"/>`)
    parts.push(`<circle cx="0" cy="-152" r="5" fill="#33405a"/><circle cx="0" cy="-134" r="5" fill="#33405a"/><circle cx="0" cy="-116" r="5" fill="#33405a"/>`)
    parts.push(`<path d="M-38 -146 L-92 -176 M-74 -166 L-84 -188 M38 -146 L92 -176 M74 -166 L84 -188" stroke="#7d5a45" stroke-width="5" stroke-linecap="round" fill="none"/>`)
  }
  if (fill >= 75) {
    const head = `<circle cx="0" cy="-206" r="32" fill="${snow}"/>
<g>
<ellipse cx="-11" cy="-212" rx="4.5" ry="5.5" fill="#26314a"><animate attributeName="ry" values="5.5;5.5;0.6;5.5;5.5" keyTimes="0;0.9;0.93;0.96;1" dur="5s" repeatCount="indefinite"/></ellipse>
<ellipse cx="11" cy="-212" rx="4.5" ry="5.5" fill="#26314a"><animate attributeName="ry" values="5.5;5.5;0.6;5.5;5.5" keyTimes="0;0.9;0.93;0.96;1" dur="5s" repeatCount="indefinite"/></ellipse></g>
<circle cx="-12.5" cy="-214" r="1.6" fill="#fff"/><circle cx="9.5" cy="-214" r="1.6" fill="#fff"/>
<path d="M0 -203 L24 -198 L0 -196 Z" fill="#ff9a3c"/>
<path d="M-9 -190 Q0 -183 9 -190" stroke="#26314a" stroke-width="3" fill="none" stroke-linecap="round"/>
<circle cx="-19" cy="-196" r="6" fill="#ff9fb1" opacity="0.6"/><circle cx="19" cy="-196" r="6" fill="#ff9fb1" opacity="0.6"/>`
    parts.push(head)
  }
  if (fill >= 90) {
    parts.push(`<path d="M-30 -180 Q0 -168 30 -180 L30 -170 Q0 -158 -30 -170Z" fill="#e8505b"/><path d="M14 -172 L22 -136 L34 -140 L26 -174Z" fill="#e8505b"/>
<rect x="-30" y="-238" width="60" height="8" rx="4" fill="#2c3550"/><rect x="-20" y="-272" width="40" height="36" rx="5" fill="#2c3550"/><rect x="-20" y="-248" width="40" height="7" fill="#e8505b"/>`)
  }
  return `<g transform="translate(${x} ${ground})">${parts.join('')}</g>`
}

export function sceneSvg(fill: number | null): string {
  const f = Math.max(0, Math.min(100, fill ?? 0))
  const r = rng(20261124)
  // ground snow: a thin dusting at 0%, up to the cabin's eaves at 100%
  // (the roof, chimney smoke and treetops always peek out: cozy, never buried)
  const driftTop = H - (40 + f * 2.55)

  const stars: string[] = []
  for (let i = 0; i < 46; i++) {
    const x = r() * W
    const y = r() * 420
    const s = 0.8 + r() * 1.6
    const d = (2.5 + r() * 4).toFixed(1)
    stars.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(s)}" fill="#fff8e1" opacity="0.7"><animate attributeName="opacity" values="0.15;0.85;0.15" dur="${d}s" begin="${f1(r() * 4)}s" repeatCount="indefinite"/></circle>`)
  }

  // more flakes as the window fills: a light flurry when fresh, a proper snowfall near the top
  const count = 70 + Math.round(f * 1.1)
  const flakes: string[] = []
  for (let i = 0; i < count; i++) {
    const x = r() * W
    const size = 1.6 + r() * r() * 4.4
    const dur = 9 + (1 - size / 6) * 12 + r() * 4
    const sway = 18 + r() * 40
    const begin = -r() * dur
    const op = 0.55 + r() * 0.45
    flakes.push(`<g><animateTransform attributeName="transform" type="translate" values="0 0;${f1(sway)} 0;0 0;${f1(-sway)} 0;0 0" dur="${f1(dur / 2.2)}s" begin="${f1(begin)}s" repeatCount="indefinite"/><circle cx="${f1(x)}" cy="-10" r="${f1(size)}" fill="#ffffff" opacity="${op.toFixed(2)}"><animate attributeName="cy" from="-12" to="${H + 12}" dur="${f1(dur)}s" begin="${f1(begin)}s" repeatCount="indefinite"/></circle></g>`)
  }

  const hillY = 700
  const ground = driftY(1180, driftTop) + 6

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice">
<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1838"/><stop offset="0.55" stop-color="#22406f"/><stop offset="1" stop-color="#4a6fa3"/></linearGradient>
<radialGradient id="moon" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fff6dc" stop-opacity="0.55"/><stop offset="1" stop-color="#fff6dc" stop-opacity="0"/></radialGradient>
<radialGradient id="glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffcf7a" stop-opacity="0.45"/><stop offset="1" stop-color="#ffcf7a" stop-opacity="0"/></radialGradient>
<radialGradient id="glass" cx="0.5" cy="0.45" r="0.75"><stop offset="0.62" stop-color="#ffffff" stop-opacity="0"/><stop offset="0.92" stop-color="#bcd6ff" stop-opacity="0.10"/><stop offset="1" stop-color="#e6f0ff" stop-opacity="0.22"/></radialGradient>
<linearGradient id="drift" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eef4fc"/><stop offset="1" stop-color="#c9d8ee"/></linearGradient>
</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
${stars.join('')}
<circle cx="1330" cy="170" r="150" fill="url(#moon)"/>
<circle cx="1330" cy="170" r="54" fill="#fff4d6"/>
<circle cx="1312" cy="158" r="9" fill="#f1e4bf" opacity="0.7"/><circle cx="1346" cy="188" r="6" fill="#f1e4bf" opacity="0.7"/>
<path d="M0 ${hillY} Q260 600 560 670 T1100 640 T1600 660 L1600 ${H} L0 ${H}Z" fill="#35588c"/>
<path d="M0 ${hillY + 40} Q300 660 640 720 T1260 700 T1600 720 L1600 ${H} L0 ${H}Z" fill="#dbe7f7" opacity="0.85"/>
${pine(180, 800, 1.15)}${pine(320, 820, 0.85)}${pine(1440, 810, 1.2)}${pine(1540, 830, 0.8)}
${cabin(800, 830)}
${flakes.slice(0, Math.floor(count / 2)).join('')}
<path d="${driftPath(driftTop)}" fill="url(#drift)"/>
<path d="${driftEdge(driftTop)}" fill="none" stroke="#ffffff" stroke-width="3" opacity="0.9"/>
${snowman(1180, ground, f)}
${flakes.slice(Math.floor(count / 2)).join('')}
<rect width="${W}" height="${H}" fill="url(#glass)"/>
<path d="M150 260 Q260 90 470 50" stroke="#ffffff" stroke-width="10" stroke-linecap="round" fill="none" opacity="0.07"/>
</svg>`
}
