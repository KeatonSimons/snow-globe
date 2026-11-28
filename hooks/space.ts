import { bodyPx, scalePx, type BodyKind, type CtxView, type WormBody } from './ledger'
// The galaxy scene as one SVG document. Pure: same fill in, same picture out.
// fill = how full the conversation's context window is, 0..100 (null = not measured yet).
//
// A supermassive black hole at the center of a galaxy that consumes all of the matter in that
// galaxy and then starts anew. So: a full spiral galaxy with a small black hole at
// its heart when the chat is fresh. As the window fills, the hole grows, its accretion disk brightens,
// the arms wind inward and thin out as their stars and gas fall in, and past ~80% the feeding hole
// lights quasar jets. Near 100% the galaxy is gone: only the hole, its disk and its jets remain.
// A compaction drops the fill, so the next picture is a small hole in a full galaxy again: it starts anew.
// Motion is slow on purpose: a backdrop to work in front of, never a show competing with the chat.

const W = 1600
const H = 1000
const CX = 800
const CY = 500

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
const TILT = 0.34 // how flat the galaxy disc looks from our angle
// The accretion disk is seen closer to edge-on than the galaxy (it need not share the galaxy's plane). At the galaxy's
// tilt the near half of the disk filled the whole lower half of the shadow and read as "a half-full glass"; flatter, it crosses the
// shadow as a band with black showing beneath it, the classic look.
const DTILT = 0.22

// Stars are written compactly: one <path> per (colour, size, brightness) bucket, each star a zero-length segment with a
// round cap. The app refuses a backdrop source over 131,072 characters; one <circle> per star blew past it.
type Dot = { x: number; y: number; s: number; col: string; op: number }
function dots(list: Dot[]) {
  const buckets = new Map<string, string>()
  for (const d of list) {
    const key = `${d.col}|${(Math.round(d.s * 2) / 2).toFixed(1)}|${(Math.round(d.op * 4) / 4).toFixed(2)}`
    buckets.set(key, (buckets.get(key) ?? '') + `M${Math.round(d.x)} ${Math.round(d.y)}h0`)
  }
  let out = ''
  for (const [key, d] of buckets) {
    const [col, s, op] = key.split('|')
    out += `<path d="${d}" stroke="${col}" stroke-width="${(Number(s) * 2).toFixed(1)}" stroke-linecap="round" opacity="${op}" vector-effect="non-scaling-stroke"/>`
  }
  return out
}

// The galaxy's stars: two log-spiral arms around the hole. What is left depends on k (0 fresh .. 1 full):
// fewer stars survive, the outer edge pulls in, and nothing survives inside the accretion disk.
function galaxyStars(k: number, diskOuter: number, r: () => number) {
  const total = 1900
  const survive = Math.pow(1 - k, 1.35)
  const outer = 720 - 120 * k // the galaxy keeps its size; only stars that stray inside the disk are lost
  const list: Dot[] = []
  const clouds: string[] = []
  for (let i = 0; i < total; i++) {
    const arm = i % 2
    const t = Math.pow(r(), 1.7) // densest near the middle, thinning outward (a real disc galaxy), not a thin ring
    const rad = diskOuter * 0.55 + t * (outer - diskOuter * 0.55)
    const wind = 4.2 + k * 2.4 // the arms wind tighter as matter spirals in
    const theta = arm * Math.PI + t * wind + (r() - 0.5) * (0.6 - t * 0.25)
    const keep = r() < survive
    if (!keep || (rad < diskOuter * 1.05 && r() < 0.9)) continue // a few stars still show across the disk region, in projection
    const jitter = (r() - 0.5) * (14 + t * 46)
    const x = CX + Math.cos(theta) * rad + jitter
    const y = CY + Math.sin(theta) * rad + jitter
    const s = 0.7 + r() * (t < 0.3 ? 2.0 : 1.4)
    const col = r() < 0.3 ? '#ffd7ad' : r() < 0.55 ? '#cddcff' : '#ffffff'
    list.push({ x, y, s, col, op: 0.5 + r() * 0.5 })
  }
  // soft gas and dust clouds along the arms (they are eaten too)
  for (let i = 0; i < 70; i++) {
    const arm = i % 2
    const t = 0.12 + r() * 0.85
    const rad = diskOuter * 1.1 + t * (outer - diskOuter * 1.1)
    const theta = arm * Math.PI + t * (4.2 + k * 2.4) + (r() - 0.5) * 0.3
    if (r() >= survive || rad <= diskOuter) continue
    const x = CX + Math.cos(theta) * rad
    const y = CY + Math.sin(theta) * rad
    const cr = 18 + r() * 34
    clouds.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(cr)}" fill="url(#${r() < 0.5 ? 'cloudA' : 'cloudB'})" opacity="${f2(0.35 + r() * 0.35)}"/>`)
  }
  return clouds.join('') + dots(list)
}

// Gas falling in: a few glowing streams spiralling onto the disk, strongest mid-feast.
function infall(k: number, diskOuter: number, r: () => number) {
  const strength = Math.sin(Math.PI * Math.min(1, k * 1.1)) // 0 at the start, peak mid-way, fading as the food runs out
  if (strength < 0.05) return ''
  const out: string[] = []
  for (let s = 0; s < 4; s++) {
    const start = r() * Math.PI * 2
    const r0 = Math.min(560 - 280 * k, diskOuter * (1.8 + r() * 1.0))
    let d = ''
    for (let j = 0; j <= 40; j++) {
      const u = j / 40
      const rad = r0 - (r0 - diskOuter * 0.95) * u
      const th = start + u * 2.6
      const x = CX + Math.cos(th) * rad
      const y = CY + Math.sin(th) * rad
      d += `${j ? 'L' : 'M'}${f1(x)} ${f1(y)} `
    }
    out.push(`<path d="${d}" fill="none" stroke="url(#gas)" stroke-width="${f1(2 + r() * 3)}" stroke-linecap="round" opacity="${f2(0.15 + strength * 0.35)}"/>`)
  }
  return out.join('')
}


// The disk heats up with the chat: dim red → orange → yellow-white → blazing blue-white (a quasar).
function mix(a: string, b: string, t: number) {
  const pa = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16))
  const pb = [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16))
  return '#' + pa.map((v, i) => Math.round(v + (pb[i]! - v) * t).toString(16).padStart(2, '0')).join('')
}
function heatStops(h: number) {
  // each stop goes cold → warm → hot along three legs; left side = the approaching (Doppler-bright) side
  const legs = [
    ['#d9824f', '#fff1d6', '#ffffff'],
    ['#a8481f', '#ffc56b', '#e6f2ff'],
    ['#6e2412', '#ff7a2e', '#a9d4ff'],
    ['#3a120b', '#b8361a', '#ffb27a'],
  ]
  return legs.map(([c0, c1, c2]) => (h < 0.5 ? mix(c0!, c1!, h / 0.5) : mix(c1!, c2!, (h - 0.5) / 0.5)))
}

// ── THE STORY: a black hole tearing apart stars and planets and consuming matter until it grows gigantic, then collapses and
//    starts again. Each piece is keyed to the fill so a glance tells you how full the chat is.

// a point on the disc plane (the galaxy is seen tilted)
const onDisc = (theta: number, d: number, tilt = TILT): [number, number] => [CX + Math.cos(theta) * d, CY + Math.sin(theta) * d * tilt]

// A spiral path on the disc plane from radius r0 down to r1, starting at angle a0, winding `turns` radians.
function spiralPath(a0: number, r0: number, r1: number, turns: number, steps = 28) {
  let d = ''
  for (let j = 0; j <= steps; j++) {
    const u = j / steps
    // Matter falling in is torqued from the galaxy's plane into the accretion disk's plane, so a stream
    // ends INSIDE the disk instead of hanging above it on a steeper tilt
    const [x, y] = onDisc(a0 + u * turns, r0 + (r1 - r0) * Math.pow(u, 1.4), TILT + (DTILT - TILT) * Math.pow(u, 0.8))
    d += `${j ? 'L' : 'M'}${f1(x)} ${f1(y)}`
  }
  return d
}

// ── TRUE PROPORTIONS: the black hole is by far the most massive object, and sizes are to scale. The star is a real red dwarf, Proxima Centauri (Kervella et al. 2017,
//    A&A 598 L7: R = 0.1542 R☉ = 107,277 km, M = 0.1221 M☉, T ≈ 3,040 K), and the planet is Jupiter (equatorial radius 71,492 km,
//    M = 9.546×10⁻⁴ M☉). Diameter ratio star : planet = 1.50 : 1, exactly, in every frame; neither ever changes size.
//    One fixed scale for the whole scene: Jupiter's radius = R_JUP px, so 1 px = 71,492 / R_JUP km. The hole's size IS its mass:
//    shadow radius = 2.6 Rs, Rs = 2.95 km per solar mass, so M = (shadow px / 2.6) × KM_PX / 2.95 M☉.
export const R_JUP = 14
export const KM_PX = 71492 / R_JUP
export const R_STAR = R_JUP * 107277 / 71492 // Proxima Centauri: 1.50 Jupiter radii
export const M_STAR = 0.1221 // Proxima's mass in solar masses
export const M_JUP = 9.546e-4 // Jupiter's mass in solar masses
export const holeRs = (k: number) => 10 + 170 * Math.pow(k, 0.75) // the shadow's radius in px
export const holeMass = (rs: number) => rs / 2.6 * KM_PX / 2.95 // solar masses
// tidal radius: a body of radius R and mass m (M☉) is pulled apart inside R_t = R (M / m)^(1/3)
export const tidalR = (R: number, m: number, M: number) => R * Math.cbrt(M / m)
// A red dwarf is ~35× denser than Jupiter, so Jupiter's tidal radius is ~3.3× the star's. The planet dives deeper than its tidal
// radius (penetration β = R_t / pericentre = 3, a plunging orbit, still ~40 Rs out and far outside the disk), so both events play at
// a similar distance from the hole. The star grazes its own tidal radius (β = 1).
export const PL_BETA = 3

// a point in a body's own orbital plane, seen tilted by T and turned by pa on the sky (pa 0, T DTILT = the accretion disk's plane)
function sky(th: number, d: number, T: number, pa: number): [number, number] {
  const x0 = Math.cos(th) * d
  const y0 = Math.sin(th) * d * T
  const c = Math.cos(pa)
  const s = Math.sin(pa)
  return [CX + x0 * c - y0 * s, CY + x0 * s + y0 * c]
}
// Debris falling from a body's orbit into the disk: radius drops from r0 to r1 while the plane is torqued from (T0, pa0) into the
// disk's plane, so every stream ENDS in the disk. Angles decrease = the disk's sense of rotation (left side approaching).
function fallPath(a0: number, r0: number, r1: number, turns: number, T0: number, pa0: number, steps = 56, bend = 2.6) {
  let d = ''
  for (let j = 0; j <= steps; j++) {
    const u = j / steps
    const w = Math.pow(u, 0.7)
    const [x, y] = sky(a0 + u * turns, r1 + (r0 - r1) * Math.pow(1 - u, bend), T0 + (DTILT - T0) * w, pa0 * (1 - w))
    d += `${j ? 'L' : 'M'}${f1(x)} ${f1(y)}`
  }
  return d
}
// beads that speed up as they fall (orbits are faster closer in): ease-in along the path
const fallMotion = (path: string, dur: number, begin: number, reach = 1) =>
  `<animateMotion path="${path}" dur="${f1(dur)}s" begin="${f2(begin)}s" repeatCount="indefinite" keyPoints="0;${f2(reach)}" keyTimes="0;1" calcMode="spline" keySplines="0.55 0 0.95 0.6"/>`

// 45–66%: A SUN-LIKE STAR IS TORN APART (a tidal disruption). It arrives on a near-parabolic orbit in front of the hole (near side,
// below it), a hot glowing sun with a corona. At its tidal radius (≈44–48 Rs, far outside the disk, true to physics) it stretches:
// round → teardrop → a long ribbon. Half the debris is bound: the ribbon's leading end wraps round the hole and pours into the disk,
// which flares where it lands; the other half is flung outward in a fainter tail. By 66% the star is gone and the disk is brighter.
const STAR_K0 = 0.45
const STAR_K1 = 0.66
const STAR_PERI = 0.33 // the moment of pericentre, as a fraction of the star's window
const STAR_T = 0.2
const STAR_PA = 0.1
export const starPeriPx = () => tidalR(R_STAR, M_STAR, holeMass(holeRs(STAR_K0 + STAR_PERI * (STAR_K1 - STAR_K0))))
function tornStar(k: number, rs: number, diskIn: number) {
  if (k < STAR_K0 || k > STAR_K1) return { back: '', front: '' }
  const u = (k - STAR_K0) / (STAR_K1 - STAR_K0)
  const rp = starPeriPx()
  const thP = Math.PI / 2 // pericentre on the near side
  const phi0 = 0.33 // where it enters, in its orbit (radians before pericentre)
  const phi = u < STAR_PERI ? phi0 * (1 - u / STAR_PERI) : -0.3 * (u - STAR_PERI) / (1 - STAR_PERI)
  const rr = (p: number) => 2 * rp / (1 + Math.cos(p)) // parabola
  const th = thP + phi
  const [x, y] = sky(th, rr(phi), STAR_T, STAR_PA)
  // stretch: round until it nears the tidal radius, a teardrop at pericentre, then the star is unwound into its own stream
  const stretch = u < STAR_PERI - 0.12 ? 0 : Math.min(1, (u - (STAR_PERI - 0.12)) / 0.3)
  const left = u < 0.5 ? 1 : Math.max(0, 1 - (u - 0.5) / 0.42) // how much of the star is still a body
  const R = R_STAR * Math.sqrt(left) // what is left of the sphere (never larger than the star itself)
  const glow = 0.35 + 0.65 * left
  const reach = Math.min(1, Math.max(0, (u - STAR_PERI + 0.04) / 0.36)) // how far the bound stream has fallen yet
  const fade = u > 0.92 ? Math.max(0, (1 - u) / 0.08) : 1
  // bound half: from the star round the hole and into the disk
  const bound = fallPath(th, rr(phi), diskIn * 1.08, -3.9, STAR_T, STAR_PA, 72, 5)
  // unbound half: flung outward behind the star, fainter
  let outD = ''
  for (let j = 0; j <= 18; j++) {
    const p = phi + j * 0.05 // it trails behind the star, outside its orbit (the unbound half)
    const [ox, oy] = sky(thP + p, rr(phi) * (1 + j * 0.06), STAR_T, STAR_PA)
    outD += `${j ? 'L' : 'M'}${f1(ox)} ${f1(oy)}`
  }
  // the star is drawn out ALONG its stream (the tidal pull stretches it toward the hole, the orbit shears that into the stream's line)
  const pts = bound.slice(1).split('L').slice(0, 5).map(q => q.split(' ').map(Number))
  const toward = Math.atan2(pts[4]![1]! - y, pts[4]![0]! - x) * 180 / Math.PI
  const sw = 3 + 9 * stretch
  let beads = ''
  if (reach > 0.05) for (let i = 0; i < 7; i++) {
    const dur = 6.5
    beads += `<circle r="${f1(1.5 + 0.6 * (i % 2))}" fill="#ffd2aa" opacity="0">${fallMotion(bound, dur, -i * dur / 7, reach)}<animate attributeName="opacity" values="0;0.95;0.9;0" keyTimes="0;0.1;0.85;1" dur="${f1(dur)}s" begin="${f2(-i * dur / 7)}s" repeatCount="indefinite"/></circle>`
  }
  const grad = `<linearGradient id="tsg" gradientUnits="userSpaceOnUse" x1="${f1(x)}" y1="${f1(y)}" x2="${CX}" y2="${CY}"><stop offset="0" stop-color="#ffd9b8"/><stop offset="0.5" stop-color="#ff9c5c"/><stop offset="1" stop-color="#ff6a3a" stop-opacity="0.7"/></linearGradient>`
  const ribbon = (front: boolean) => reach > 0 ? `<path d="${bound}" pathLength="1" stroke-dasharray="${f2(reach)} 2" fill="none" stroke="url(#tsg)" stroke-width="${f1(sw * 2.2)}" stroke-linecap="round" opacity="${f2(front ? 0.3 : 0.3)}" filter="url(#soft2)"/>
<path d="${bound}" pathLength="1" stroke-dasharray="${f2(reach)} 2" fill="none" stroke="url(#tsg)" stroke-width="${f1(1.6 + sw * 0.35)}" stroke-linecap="round" opacity="0.92" filter="url(#soft)"/>` : ''
  // the teardrop: a sphere of radius R drawn out toward the hole, its tip feeding the stream
  const L = R * (1 + 2.6 * stretch)
  // Tides stretch a star from BOTH ends (the near side is pulled toward the hole, the far side left behind), so it is drawn as
  // a spindle: the long tip feeds the bound stream, the shorter back tip feeds the unbound tail flung outward.
  const drop = (len: number) => {
    const aa = Math.acos(Math.min(0.999, R / Math.max(len, R * 1.001)))
    return `M${f1(len)} 0L${f1(R * Math.cos(aa))} ${f1(R * Math.sin(aa))}A${f1(R)} ${f1(R)} 0 1 1 ${f1(R * Math.cos(aa))} ${f1(-R * Math.sin(aa))}Z`
  }
  const Lb = R * (1 + 1.7 * stretch)
  const tear = stretch > 0.02
    ? `<g filter="url(#soft2)" opacity="0.8"><path d="${drop(L * 1.08)}" fill="#ff8a4a"/><path d="${drop(Lb * 1.08)}" transform="rotate(180)" fill="#ff8a4a"/></g><path d="${drop(L)}" fill="url(#sunBody)"/><path d="${drop(Lb)}" transform="rotate(180)" fill="url(#sunBody)"/>`
    : `<circle r="${f1(R)}" fill="url(#sunBody)"/>`
  // the hot spot where the stream lands in the disk, brightening the disk there
  const [hx, hy] = sky(-3.9 + th, diskIn * 1.08, DTILT, 0)
  const land = reach > 0.9 ? `<ellipse cx="${f1(hx)}" cy="${f1(hy)}" rx="${f1(rs * 0.9)}" ry="${f1(rs * 0.3)}" fill="url(#starGlow)" opacity="${f2(0.75 * fade)}" filter="url(#soft2)"/>` : ''
  const back = `<g opacity="${f2(fade)}">${grad}
<path d="${outD}" pathLength="1" stroke-dasharray="${f2(Math.max(0.02, reach))} 2" fill="none" stroke="#ffb88a" stroke-width="${f1(2 + 6 * stretch)}" stroke-linecap="round" opacity="${f2(0.2 + 0.15 * stretch)}" filter="url(#soft2)"/>
${ribbon(false)}${beads}${land}
<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(R_STAR * 2.6)}" fill="url(#corona)" opacity="${f2(glow)}"/>
<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(toward)})">${left > 0.02 ? tear : ''}</g>
</g>`
  // the stretch of stream that crosses IN FRONT of the shadow (near side) is drawn again over it
  const front = reach > 0 ? `<g opacity="${f2(fade)}" clip-path="url(#nearHole)">${ribbon(true)}</g>` : ''
  return { back, front }
}

// 60–88%: A JUPITER-SIZED PLANET IS TORN APART. True size: 1/9.73 of the star, so it is small — it reads by what a small world
// carries: tan cloud bands, a day side lit by the disk with a terminator, its own faint orbit line, then the Shoemaker-Levy 9
// "string of pearls" as it breaks into a chain of chunks along that orbit; the chunks fall in one by one and flare as they hit
// the disk. It orbits on the FAR side (above the hole), off to the right of the jets; its pieces pass BEHIND the shadow on the far
// side and IN FRONT on the near side. Jupiter is as dense as the Sun, so it comes apart at a similar distance (≈1.06× in R_t).
const PL_K0 = 0.6
const PL_K1 = 0.88
const PL_PERI = 0.3
const PL_T = 0.2
const PL_PA = 0.62
const PL_E = 0.55
export const planetPeriPx = () => tidalR(R_JUP, M_JUP, holeMass(holeRs(PL_K0 + PL_PERI * (PL_K1 - PL_K0)))) / PL_BETA
function tornPlanet(k: number, rs: number, diskIn: number, r: () => number) {
  if (k < PL_K0 || k > PL_K1) return { back: '', front: '' }
  const u = (k - PL_K0) / (PL_K1 - PL_K0)
  const rp = planetPeriPx()
  const thP = -Math.PI / 2 // pericentre on the far side
  const rr = (p: number) => rp * (1 + PL_E) / (1 + PL_E * Math.cos(p))
  const phi = u < PL_PERI ? 0.16 * (1 - u / PL_PERI) : -0.1 * (u - PL_PERI) / (1 - PL_PERI)
  const at = (p: number) => sky(thP + p, rr(p), PL_T, PL_PA)
  const [x, y] = at(phi)
  const toward = Math.atan2(CY - y, CX - x) * 180 / Math.PI
  const fade = u > 0.93 ? Math.max(0, (1 - u) / 0.07) : 1
  // its orbit, a faint line (the arc near pericentre that is on screen)
  let orbit = ''
  for (let j = 0; j <= 40; j++) {
    const p = 0.3 - j * 0.015
    const [ox, oy] = at(p)
    orbit += `${j ? 'L' : 'M'}${f1(ox)} ${f1(oy)}`
  }
  const broken = u >= PL_PERI + 0.06
  const s = R_JUP / 10 // the planet is drawn at radius 10 and scaled to its true size
  // Body (fixed bands + a ring system, tilted as seen from here) and its lighting (day side toward the disk, night side away) are
  // drawn separately, so the bands do not swing round with the light. No rings: Jupiter's real rings are
  // too faint to see, and drawn rings span wider than the red dwarf (1.5 Jupiter radii), so the star would not read as the bigger body.
  const squeeze = u > PL_PERI - 0.08 && !broken ? 1.35 : 1 // drawn out toward the hole just before it breaks
  const planet = `<g transform="translate(${f1(x)} ${f1(y)}) scale(${f2(s)}) rotate(${f1(toward)}) scale(${f2(squeeze)} 1) rotate(${f1(-toward)})">
<circle r="15" fill="url(#dust)" opacity="0.5"/>
<g transform="rotate(-14)"><circle r="10" fill="#e8c890"/><g clip-path="url(#jupClip)"><rect x="-11" y="-11" width="22" height="3" fill="#9c8468"/><rect x="-11" y="-7" width="22" height="2.2" fill="#b98a5c"/><rect x="-11" y="-4.2" width="22" height="1.4" fill="#f4e2bd"/><rect x="-11" y="-2.4" width="22" height="2.6" fill="#a8774c"/><rect x="-11" y="0.6" width="22" height="1.6" fill="#f6e6c4"/><rect x="-11" y="2.8" width="22" height="2.6" fill="#b07c50"/><rect x="-11" y="6.2" width="22" height="1.4" fill="#c9a57a"/><rect x="-11" y="8.2" width="22" height="3" fill="#9c8468"/><ellipse cx="-2.5" cy="4.1" rx="2.4" ry="1.3" fill="#c0573c"/></g></g>
<g transform="rotate(${f1(toward)})"><circle r="10" fill="url(#jupNight)"/><circle r="10.6" fill="none" stroke="#fff0d0" stroke-width="1" opacity="0.7" stroke-dasharray="0 12 16.6 100"/></g>
</g>`
  // the string of pearls: chunks spread along the orbit, the first ones peeling off and falling in
  const n = 11
  let pearls = ''
  let falls = ''
  let fronts = ''
  if (broken) {
    const v = (u - PL_PERI - 0.06) / (1 - PL_PERI - 0.06) // 0 = just broken, 1 = all eaten
    const spread = 0.003 + 0.01 * Math.min(1, v * 2) // the chain lengthens along the orbit (inner pieces run ahead)
    const gone = Math.floor(n * Math.max(0, (v - 0.12) / 0.8)) // how many have fallen in
    for (let i = 0; i < n; i++) {
      const p = phi + (i - (n - 1) / 2) * spread
      const sz = R_JUP * (0.35 + 0.35 * r())
      const [px, py] = at(p)
      if (i >= gone) pearls += `<circle cx="${f1(px)}" cy="${f1(py)}" r="${f2(Math.max(0.7, sz))}" fill="${i % 3 ? '#e2c193' : '#b98a5c'}"/><circle cx="${f1(px)}" cy="${f1(py)}" r="${f1(sz * 2.4)}" fill="url(#dust)"/>`
    }
    // the chain's own dust: a tan smear along the orbit through the pieces (Shoemaker-Levy 9's look)
    let chain = ''
    for (let i = gone; i < n; i++) { const [cx, cy] = at(phi + (i - (n - 1) / 2) * spread); chain += `${chain ? 'L' : 'M'}${f1(cx)} ${f1(cy)}` }
    if (chain.includes('L')) pearls = `<path d="${chain}" fill="none" stroke="#e8c898" stroke-width="${f1(R_JUP * 0.8)}" stroke-linecap="round" opacity="0.35" filter="url(#soft)"/>` + pearls
    // pieces falling in: each spirals from the chain into the disk, faster as it goes, and flares as it hits
    const nf = Math.min(n, gone + 2)
    for (let i = 0; i < nf; i++) {
      const p = phi + (i - (n - 1) / 2) * spread
      const path = fallPath(thP + p, rr(p), diskIn * (1.05 + 0.25 * r()), -2.9 - r() * 0.5, PL_T, PL_PA, 48, 7)
      const dur = 7 + r() * 3
      const b = -r() * dur
      falls += `<path d="${path}" fill="none" stroke="url(#tpg)" stroke-width="2.4" stroke-linecap="round" opacity="0.3" filter="url(#soft)"/>`
      falls += `<circle r="2.2" fill="#f2d2a2" opacity="0">${fallMotion(path, dur, b)}<animate attributeName="opacity" values="0;0.95;0.95;0" keyTimes="0;0.08;0.9;1" dur="${f1(dur)}s" begin="${f1(b)}s" repeatCount="indefinite"/></circle>`
      // the flare where it lands, timed to the moment it arrives
      const end = path.slice(path.lastIndexOf('L') + 1).split(' ')
      falls += `<circle cx="${end[0]}" cy="${end[1]}" r="2" fill="url(#flareG)" opacity="0"><animate attributeName="opacity" values="0;0;1;0" keyTimes="0;0.9;0.93;1" dur="${f1(dur)}s" begin="${f1(b)}s" repeatCount="indefinite"/><animate attributeName="r" values="2;2;${f1(rs * 0.35)};${f1(rs * 0.55)}" keyTimes="0;0.9;0.94;1" dur="${f1(dur)}s" begin="${f1(b)}s" repeatCount="indefinite"/></circle>`
      fronts += `<path d="${path}" fill="none" stroke="url(#tpg)" stroke-width="2.2" stroke-linecap="round" opacity="0.22" filter="url(#soft)"/>`
    }
  }
  const grad = `<linearGradient id="tpg" gradientUnits="userSpaceOnUse" x1="${f1(x)}" y1="${f1(y)}" x2="${CX}" y2="${CY}"><stop offset="0" stop-color="#e2c193"/><stop offset="0.6" stop-color="#ffb070"/><stop offset="1" stop-color="#ff7a2e" stop-opacity="0.5"/></linearGradient>`
  const back = `<g opacity="${f2(fade)}">${grad}
<path d="${orbit}" fill="none" stroke="#e8d2ad" stroke-width="1.2" opacity="0.26" filter="url(#soft)"/>
${falls}${pearls}${broken ? '' : planet}
</g>`
  const front = fronts ? `<g opacity="${f2(fade)}" clip-path="url(#nearHole)">${fronts}</g>` : ''
  return { back, front }
}

// the star's debris brightens the disk as it lands: up from ~42%, peak as the star is finished (66%), settled again by ~76%
const starFeed = (k: number) => (k < 0.55 ? 0 : k < STAR_K1 ? (k - 0.55) / (STAR_K1 - 0.55) : Math.max(0, 1 - (k - STAR_K1) / 0.1))

// Always: loose gas and dust falling in, more and faster as the hole feeds.
function rain(k: number, rs: number, diskOut: number, r: () => number) {
  if (k > 0.97) return ''
  const n = Math.round(5 + 34 * k)
  let out = ''
  for (let i = 0; i < n; i++) {
    const a0 = r() * Math.PI * 2
    const r0 = diskOut * (1.4 + r() * 1.6)
    const path = spiralPath(a0, r0, rs * 1.25, -2.0 - r() * 1.4, 18)
    const dur = (9 - 5 * k) + r() * 3
    const b = -r() * dur
    out += `<circle r="${f1(1.4 + r() * 1.8)}" fill="${r() < 0.5 ? '#ffd9a0' : '#ffffff'}" opacity="0"><animateMotion path="${path}" dur="${f1(dur)}s" begin="${f1(b)}s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0.85;0.85;0" keyTimes="0;0.15;0.8;1" dur="${f1(dur)}s" begin="${f1(b)}s" repeatCount="indefinite"/></circle>`
  }
  return out
}

// ≥90%: gigantic and unstable — a slow shock ring leaves the disk.
// Three blurred rings one second apart, each starting at full brightness, read as flashing, and re-blurring three huge growing
// shapes every frame made a busy computer stutter. So the whole ≥90% state is CALM: ONE soft ring at a time, one every RING_S seconds,
// easing in and out (it is invisible at the moment it restarts, so a redraw never pops), and NO SVG filter on anything animated.
// The ring's softness is four concentric strokes stacked into a soft profile (no crisp line), and it grows by a scale transform
// (the band widens a little as it races out and fades, like a real shock front).
export const CALM_K = 0.9
export const RING_S = 3.6
const EASE2 = 'calcMode="spline" keySplines="0.42 0 0.58 1;0.42 0 0.58 1"'
function unstable(k: number, diskOut: number) {
  if (k < CALM_K) return ''
  const u = Math.min(1, (k - CALM_K) / (1 - CALM_K))
  const a = 0.06 + 0.04 * u // each band's peak; four stacked ≈ 0.22 at the band's middle at 90%, 0.34 at 100%
  const band = (w: number) =>
    `<ellipse rx="${f1(diskOut)}" ry="${f1(diskOut * DTILT)}" fill="none" stroke="#bfe0ff" stroke-width="${w}" stroke-opacity="0"><animate attributeName="stroke-opacity" values="0;${f2(a)};0" keyTimes="0;0.3;1" ${EASE2} dur="${RING_S}s" repeatCount="indefinite"/></ellipse>`
  return `<g id="unstable" transform="translate(${CX} ${CY})"><g><animateTransform attributeName="transform" type="scale" values="1.02;1.6" keyTimes="0;1" calcMode="spline" keySplines="0.2 0.55 0.35 1" dur="${RING_S}s" repeatCount="indefinite"/>${band(26)}${band(18)}${band(11)}${band(5)}</g></g>`
}

// After a compaction: the giant collapses in a flash and a new, small hole begins (plays once).
// A white-hot bloom that
// falls off with distance and fades fast, one soft shock front in the disk's plane that thins as it races out, and a glow that
// shrinks into the new hole.
function burst() {
  return {
    behind: `<circle cx="${CX}" cy="${CY}" r="140" fill="url(#flashCore)" opacity="0"><animate attributeName="r" values="140;40" dur="2.6s" fill="freeze"/><animate attributeName="opacity" values="0.95;0" dur="2.6s" fill="freeze"/></circle>`,
    front: `<rect width="${W}" height="${H}" fill="url(#flash)" opacity="0"><animate attributeName="opacity" values="0;0.85;0" keyTimes="0;0.1;1" dur="1.4s" fill="freeze"/></rect>
<ellipse cx="${CX}" cy="${CY}" rx="90" ry="${f1(90 * 0.45)}" fill="url(#shock)" opacity="0"><animate attributeName="rx" values="90;1250" keyTimes="0;1" keySplines="0.2 0.6 0.4 1" calcMode="spline" dur="2.2s" fill="freeze"/><animate attributeName="ry" values="${f1(90 * 0.45)};${f1(1250 * 0.45)}" keyTimes="0;1" keySplines="0.2 0.6 0.4 1" calcMode="spline" dur="2.2s" fill="freeze"/><animate attributeName="opacity" values="0;0.8;0.25;0" keyTimes="0;0.08;0.5;1" dur="2.2s" fill="freeze"/></ellipse>`,
  }
}

// ── THE REAL CONTEXT. Every body below is one item that entered this session's context window,
//    sized on the hole's own token scale (radius ∝ tokens^(1/3), so volume ∝ tokens). See ledger.ts for the mapping and estimator.
const GOLD = 2.39996 // golden angle: bodies spread round the hole without clumping
function orbit(th: number, d0: number, d1: number, turns: number, T: number, steps = 10) {
  let d = ''
  for (let j = 0; j <= steps; j++) {
    const u = j / steps
    const [x, y] = sky(th + u * turns, d0 + (d1 - d0) * u, T + (DTILT - T) * u * 0.5, 0)
    d += `${j ? 'L' : 'M'}${f1(x)} ${f1(y)}`
  }
  return d
}
// `calm` (≥90%): the art moves, so it carries no filter; the gas cloud's gradients already fade to nothing at the edge.
function bodyArt(kind: BodyKind, R: number, id: number, toward: number, calm = false) {
  const rot = `rotate(${f1(toward)})`
  if (kind === 'planet') return `<circle r="${f1(R)}" fill="url(#jupB)" transform="rotate(${(id * 37) % 41 - 20})"/><circle r="${f1(R)}" fill="url(#jupNight)" transform="${rot}"/>`
  if (kind === 'star') return `<circle r="${f1(R * 2.4)}" fill="url(#corona)" opacity="0.8"/><circle r="${f1(R)}" fill="url(#sunBody)"/>`
  if (kind === 'gas') return `<g${calm ? '' : ' filter="url(#soft2)"'}><ellipse rx="${f1(R * 1.25)}" ry="${f1(R * 0.8)}" fill="url(#gasA)"/><ellipse cx="${f1(R * 0.45)}" cy="${f1(-R * 0.3)}" rx="${f1(R)}" ry="${f1(R * 0.7)}" fill="url(#gasB)"/><ellipse cx="${f1(-R * 0.55)}" cy="${f1(R * 0.25)}" rx="${f1(R * 0.85)}" ry="${f1(R * 0.6)}" fill="url(#gasA)"/></g>`
  if (kind === 'comet') {
    const L = R * 7 + 24
    return `<g transform="${rot}"><path d="M0 ${f1(-R * 0.95)}L${f1(-L)} 0L0 ${f1(R * 0.95)}Z" fill="url(#cometT)"${calm ? '' : ' filter="url(#soft)"'}/></g><circle r="${f1(R * 1.8)}" fill="url(#cometG)"/><circle r="${f1(R)}" fill="#f2fbff"/>`
  }
  // dust: a loose clump of grains
  const r = rng(id * 7919)
  let g = `<circle r="${f1(R * 1.35)}" fill="url(#dust)"/>`
  let p = ''
  for (let i = 0; i < 9; i++) {
    const a = r() * Math.PI * 2
    const q = R * Math.sqrt(r())
    p += `M${f1(Math.cos(a) * q)} ${f1(Math.sin(a) * q)}h0`
  }
  return g + `<path d="${p}" stroke="#d9c4a2" stroke-width="${f1(Math.max(1.2, R * 0.32))}" stroke-linecap="round" opacity="0.9"/>`
}
const STREAM: Record<BodyKind, string> = { planet: '#e0b98a', star: '#ff9a5a', gas: '#c9a8ff', dust: '#cdb89a', comet: '#cfeaff' }
function ctxBodies(ctx: CtxView, rs: number, diskOut: number, diskIn: number, lite: boolean, calm = false) {
  let back = ''
  let front = ''
  for (const b of ctx.bodies) {
    const R = bodyPx(b.tokens, ctx.window)
    const th = b.id * GOLD
    const T = b.kind === 'comet' ? 0.62 : TILT
    const j = (b.id * 0.61803) % 1
    // age 0 = arrived this turn, out at the edge; age 1 = last turn's, close in and being torn
    const d0 = b.age <= 0 ? 520 + 200 * j : Math.max(diskOut * 1.15 + R * 1.6, 300 + 120 * j)
    const d1 = b.age <= 0 ? d0 * 0.82 : Math.max(diskOut * 1.02 + R, d0 * 0.75)
    const turns = b.age <= 0 ? -0.35 : -0.6
    const [x, y] = sky(th, d0, T, 0)
    const toward = Math.atan2(CY - y, CX - x) * 180 / Math.PI
    const torn = b.age >= 1
    const art = bodyArt(b.kind, R, b.id, toward, calm)
    // torn: the body stays round and is drawn out into a tidal tail that points at the hole (a squashed body reads as a
    // cut-out sticker), the way the torn star becomes a spindle
    const tail = torn ? `<g transform="rotate(${f1(toward)})"><path d="M${f1(-R * 0.2)} ${f1(-R * 0.8)}Q${f1(R * 2.2)} 0 ${f1(R * 4.2 + 10)} 0Q${f1(R * 2.2)} 0 ${f1(-R * 0.2)} ${f1(R * 0.8)}Z" fill="${STREAM[b.kind]}" opacity="0.75"${calm ? '' : ' filter="url(#soft)"'}/></g>` : ''
    const shape = tail + art
    const path = orbit(th, d0, d1, turns, T)
    const move = lite ? `transform="translate(${f1(x)} ${f1(y)})"` : ''
    const motion = lite ? '' : `<animateMotion path="${path}" dur="${torn ? 50 : 70}s" fill="freeze"/>`
    let s = ''
    // every body shows the way it is going: a faint dotted trail spiralling from it into the hole (solid stream once it is torn)
    const fall = fallPath(th, d0, diskIn * 1.08, torn ? -2.2 : -2.8, T, 0, lite ? 10 : 18, 3)
    s += torn
      ? `<path d="${fall}" fill="none" stroke="${STREAM[b.kind]}" stroke-width="${f1(Math.max(1.2, R * 0.45))}" stroke-linecap="round" opacity="0.45" filter="url(#soft)"/>`
      : `<path d="${fall}" fill="none" stroke="${STREAM[b.kind]}" stroke-width="1.3" stroke-dasharray="2 7" stroke-linecap="round" opacity="0.35"/>`
    s += `<g ${move}>${shape}${motion}</g>`
    if (Math.sin(th) > 0) front += s
    else back += s
  }
  return { back, front }
}
// the galactic core: the fixed instructions, present from the start, a golden bulge whose volume is their tokens (hole + core)
function ctxCore(ctx: CtxView) {
  if (ctx.core <= 0) return ''
  const Rc = scalePx(ctx.window) * Math.cbrt(ctx.hole + ctx.core)
  return `<circle cx="${CX}" cy="${CY}" r="${f1(Rc * 1.25)}" fill="url(#coreG)"/>`
}
// THE ONE NAMED FICTION: at a compaction a wormhole opens from the hole and carries the summary and the memory files written
// this session up into "the brain" (the stored memory). Everything else on screen is the data.
const BRAIN: [number, number] = [1390, 165]
function wormhole(worm: WormBody[], window: number, rs: number, calm = false) {
  const [bx, by] = BRAIN
  const sx = CX + rs * 0.75
  const sy = CY - rs * 0.66 // the throat opens at the hole's rim, so nothing rides across the shadow's face
  const tube = `M${f1(sx)} ${f1(sy)}Q1230 ${f1(Math.min(470, sy))} ${bx} ${by}`
  const big = Math.max(...worm.map(w => bodyPx(w.tokens, window)), 10)
  const w0 = Math.max(rs * 0.9, big * 1.4)
  let rings = ''
  for (let i = 0; i < 9; i++) {
    const u = i / 9
    const x = (1 - u) * (1 - u) * sx + 2 * u * (1 - u) * 1230 + u * u * bx
    const y = (1 - u) * (1 - u) * sy + 2 * u * (1 - u) * Math.min(470, sy) + u * u * by
    const rx = w0 * (1 - u) + 16 * u
    rings += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(rx)}" ry="${f1(rx * 0.42)}" transform="rotate(-38 ${f1(x)} ${f1(y)})" fill="none" stroke="#9fdcff" stroke-width="${f1(2 + 3 * (1 - u))}" opacity="0"><animate attributeName="opacity" values="0;0.8;0.25" keyTimes="0;0.3;1" dur="2.4s" begin="${f2(0.4 + u * 0.8)}s" fill="freeze"/></ellipse>`
  }
  const r = rng(424242)
  let nodes = ''
  let links = ''
  const pts: [number, number][] = []
  for (let i = 0; i < 11; i++) {
    const a = r() * Math.PI * 2
    const q = 14 + r() * 40
    pts.push([bx + Math.cos(a) * q, by + Math.sin(a) * q * 0.8])
  }
  pts.forEach(([x, y], i) => {
    const [x2, y2] = pts[(i * 3 + 1) % pts.length]!
    links += `M${f1(x)} ${f1(y)}L${f1(x2)} ${f1(y2)}`
    nodes += `M${f1(x)} ${f1(y)}h0`
  })
  const brain = `<circle cx="${bx}" cy="${by}" r="95" fill="url(#brainG)" opacity="0"><animate attributeName="opacity" values="0;0.9;0.65" keyTimes="0;0.4;1" dur="4s" begin="0.6s" fill="freeze"/></circle><g opacity="0"><path d="${links}" stroke="#b8e6ff" stroke-width="1.2" opacity="0.55"/><path d="${nodes}" stroke="#eaf8ff" stroke-width="5" stroke-linecap="round"/><animate attributeName="opacity" values="0;1" dur="1.5s" begin="1s" fill="freeze"/></g>`
  let ride = ''
  worm.forEach((w, i) => {
    const R = bodyPx(w.tokens, window)
    const art = w.kind === 'summary'
      ? `<circle r="${f1(R * 1.9)}" fill="url(#flashCore)"/><circle r="${f1(R)}" fill="#fff6e2"/>`
      : `<circle r="${f1(R * 1.8)}" fill="url(#cometG)"/><circle r="${f1(R)}" fill="#8fe3ff"/>`
    const b = 1.2 + i * 0.7
    ride += `<g opacity="0">${art}<animateMotion path="${tube}" dur="3.6s" begin="${f2(b)}s" fill="freeze" keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines="0.5 0 0.6 1"/><animate attributeName="opacity" values="0;1;1;0.35" keyTimes="0;0.08;0.85;1" dur="3.8s" begin="${f2(b)}s" fill="freeze"/></g>`
  })
  // calm (≥90%): the throat fades in, so it is two unfiltered strokes (a wide faint one and a narrower one) instead of a blur
  const throat = calm
    ? [[1.25, 0.12, 0.07], [0.7, 0.2, 0.11]].map(([w, a, b]) => `<path d="${tube}" fill="none" stroke="#7fc8ff" stroke-width="${f1(w0 * w!)}" stroke-linecap="round" opacity="0"><animate attributeName="opacity" values="0;${a};${b}" dur="2.4s" begin="0.4s" fill="freeze"/></path>`).join('')
    : `<path d="${tube}" fill="none" stroke="#7fc8ff" stroke-width="${f1(w0 * 0.9)}" stroke-linecap="round" opacity="0" filter="url(#soft2)"><animate attributeName="opacity" values="0;0.28;0.16" dur="2.4s" begin="0.4s" fill="freeze"/></path>`
  return throat + rings + brain + ride
}

export function spaceSvg(fill: number | null, opts: { burst?: boolean; ctx?: CtxView; lite?: boolean } = {}): string {
  const ctx = opts.ctx
  const f = Math.max(0, Math.min(100, fill ?? 0))
  const k = f / 100
  const r = rng(20261126)
  const calm = k >= CALM_K // from 90% nothing animated carries an SVG filter (see unstable())

  // the hole: its shadow grows with the window; the disk scales with it
  // with the ledger, the hole's size is its real token mass on the bodies' own scale
  const rs = ctx ? Math.max(10, scalePx(ctx.window) * Math.cbrt(ctx.hole)) : holeRs(k) // shadow radius: visibly bigger every few percent, gigantic at the end (its size is its mass: holeMass)
  const diskIn = rs * 1.18 // innermost stable orbit (3 Rs) vs the shadow (~2.6 Rs): just outside the shadow's edge
  const diskOut = rs * 3.0
  const heat = Math.pow(k, 0.9)
  const hs = heatStops(heat)
  const diskGlow = Math.min(1, (0.45 + 0.55 * heat) * (1 + 0.28 * starFeed(k)))
  const jets = Math.max(0, (f - 55) / 45) // quasar jets light up past ~55%, full blast at the end

  // the far-off sky (other galaxies' stars): never eaten, it is not this galaxy
  const sky: string[] = []
  const skyDots: Dot[] = []
  for (let i = 0; i < 180; i++) {
    const x = r() * W
    const y = r() * H
    const s = 0.35 + r() * r() * 1.6
    const op = 0.2 + r() * 0.5
    if (i % 11 === 0) {
      sky.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f2(s)}" fill="#ffffff" opacity="${f2(op)}"><animate attributeName="opacity" values="${f2(op * 0.3)};${f2(op)};${f2(op * 0.3)}" dur="${f1(7 + r() * 8)}s" begin="${f1(r() * 6)}s" repeatCount="indefinite"/></circle>`)
    } else skyDots.push({ x, y, s, col: '#ffffff', op })
  }
  sky.push(dots(skyDots))

  const stars = galaxyStars(k, diskOut, r)
  // with the ledger every falling body is a real item, so the scripted star, planet, rain and infall are left out
  const star = ctx ? { back: '', front: '' } : tornStar(k, rs, diskIn)
  const planet = ctx ? { back: '', front: '' } : tornPlanet(k, rs, diskIn, r)
  const streams = ctx ? '' : infall(k, diskOut, r)
  const cb = ctx ? ctxBodies(ctx, rs, diskOut, diskIn, !!opts.lite, calm) : { back: '', front: '' }
  const armGlow = 0.5 * Math.pow(1 - k, 1.2) // the galaxy's own glow fades as it is eaten
  const outerGlow = 720 - 160 * k

  // accretion disk as a tilted ring: the far half is drawn behind the shadow, the near half in front
  // A few wide, overlapping bands under a soft blur, so the disk glows like gas but still reads as a disk.
  const ring = (half: 'far' | 'near') => {
    // Separate stroked bands read as stripes across the hole, and one thick stroke on a flattened ellipse is far too tall
    // (a stroke does not foreshorten). So the disk is a FILLED elliptical ring, the way a tilted disk really
    // projects: the whole ring softly, and its inner part again, brighter (hot gas is brightest closest in). No stripes.
    const sweep = half === 'far' ? 1 : 0
    const back = 1 - sweep
    const annulus = (r0: number, r1: number) =>
      `M${f1(CX - r1)} ${CY} A${f1(r1)} ${f1(r1 * DTILT)} 0 0 ${sweep} ${f1(CX + r1)} ${CY} L${f1(CX + r0)} ${CY} A${f1(r0)} ${f1(r0 * DTILT)} 0 0 ${back} ${f1(CX - r0)} ${CY}Z`
    const dim = half === 'near' ? 1.12 : 1 // the near half crosses IN FRONT of the shadow: it must read as glowing gas, not a tint
    const span = diskOut - diskIn
    let out = `<path d="${annulus(diskIn, diskOut)}" fill="url(#disk)" opacity="${f2(0.6 * dim)}"/>`
    out += `<path d="${annulus(diskIn, diskIn + span * 0.5)}" fill="url(#disk)" opacity="${f2(Math.min(1, 0.75 * dim))}"/>`
    // one thin bright inner edge keeps the disk crisp where it meets the shadow
    if (half === 'far') out += `<path d="M${f1(CX - diskIn * 1.04)} ${CY} A${f1(diskIn * 1.04)} ${f1(diskIn * 1.04 * DTILT)} 0 0 ${sweep} ${f1(CX + diskIn * 1.04)} ${CY}" fill="none" stroke="${hs[0]}" stroke-width="${f1(Math.max(1.5, rs * 0.04))}" opacity="0.6"/>`
    return out
  }
  // At ≥90% the disk holds still (a pulse under its blur would re-blur the whole disk every frame); the calm state's one
  // heartbeat is the ring plus the quasar glow, both unfiltered.

  // light from the far side of the disk, bent over the top and under the bottom of the shadow (lensing)
  // The far half of the disk is bent by the hole's
  // gravity into a HALO that hugs the shadow — thin and bright right at the shadow's top edge, widening and flowing into the disk at
  // both sides (the Interstellar / ray-traced look) — plus a thinner secondary image under the bottom. It used to be a thick stroked
  // loop floating half a radius off the shadow, which read as a handle. Filled ring segments, like the disk itself; the same
  // left-bright / right-dim gradient (the side turning toward us is beamed brighter), so halo and disk read as one object.
  const halo = (top: boolean, iRx: number, iRy: number, oRx: number, oRy: number) => {
    const sw = top ? 1 : 0
    return `M${f1(CX - oRx)} ${CY} A${f1(oRx)} ${f1(oRy)} 0 0 ${sw} ${f1(CX + oRx)} ${CY} L${f1(CX + iRx)} ${CY} A${f1(iRx)} ${f1(iRy)} 0 0 ${1 - sw} ${f1(CX - iRx)} ${CY}Z`
  }
  const span = diskOut - diskIn
  const lensTop =
    `<path d="${halo(true, diskIn, rs * 1.04, diskIn + span * 0.55, rs * 1.04 + span * 0.2)}" fill="url(#disk)" opacity="${f2(diskGlow * 0.38)}"/>` +
    `<path d="${halo(true, diskIn, rs * 1.025, diskIn + span * 0.3, rs * 1.025 + span * 0.075)}" fill="url(#disk)" opacity="${f2(diskGlow * 0.9)}"/>`
  const lensBot =
    `<path d="${halo(false, diskIn * 0.97, rs * 1.02, diskIn * 1.22, rs * 1.02 + span * 0.07)}" fill="url(#disk)" opacity="${f2(diskGlow * 0.5)}"/>`

  const jetLen = 260 + 520 * jets
  const knots = (dir: number) => {
    let out = ''
    for (let i = 0; i < 4; i++) {
      const y0 = CY + dir * (rs * 1.1)
      const y1 = CY + dir * Math.min(rs + jetLen, 470)
      out += `<ellipse cx="${CX}" cy="${f1(y0)}" rx="${f1(4 + rs * 0.05)}" ry="${f1(9 + rs * 0.08)}" fill="url(#knot)" opacity="0"><animate attributeName="cy" values="${f1(y0)};${f1(y1)}" dur="${f1(2.8 - jets)}s" begin="${f2(i * 0.7)}s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.95;0" dur="${f1(2.8 - jets)}s" begin="${f2(i * 0.7)}s" repeatCount="indefinite"/></ellipse>`
    }
    return out
  }
  const beam = (dir: number) => {
    const y0 = CY + dir * rs * 0.9
    const reach = Math.min(rs + jetLen, 470) // where the lobe sits, just inside the window's top and bottom
    const y1 = CY + dir * reach
    const yEnd = CY + dir * 620 // the beam itself runs past the edge and has faded to nothing by then
    const w = rs * (0.12 + 0.1 * jets)
    const g = dir < 0 ? 'jetUp' : 'jetDown'
    const lobeR = 70 + 170 * jets
    return `<path d="M${CX} ${f1(y0)} L${f1(CX - w * 5.5)} ${f1(yEnd)} L${f1(CX + w * 5.5)} ${f1(yEnd)}Z" fill="url(#${g})" opacity="0.35" filter="url(#soft2)"/>` +
      `<path d="M${CX} ${f1(y0)} L${f1(CX - w * 1.2)} ${f1(yEnd)} L${f1(CX + w * 1.2)} ${f1(yEnd)}Z" fill="url(#${g})" filter="url(#soft)"/>` +
      `<ellipse cx="${CX}" cy="${f1(y1)}" rx="${f1(lobeR)}" ry="${f1(lobeR * 0.55)}" fill="url(#lobe)" opacity="${f2(0.25 + 0.45 * jets)}" filter="url(#soft2)"/>`
  }
  // calm (≥90%): the jets' group pulse sat over blurred beams, so the group holds still at its mid brightness; the knots
  // (unfiltered) still race out along the jets
  const jet = jets > 0
    ? calm
      ? `<g opacity="${f2(0.45 + 0.5 * jets)}">${beam(-1)}${beam(1)}${knots(-1)}${knots(1)}</g>`
      : `<g opacity="${f2(0.45 + 0.55 * jets)}">${beam(-1)}${beam(1)}${knots(-1)}${knots(1)}<animate attributeName="opacity" values="${f2(0.4 + 0.5 * jets)};${f2(0.5 + 0.5 * jets)};${f2(0.4 + 0.5 * jets)}" dur="3s" repeatCount="indefinite"/></g>`
    : ''
  // a quasar outshines its galaxy: past ~75% the core blazes with a four-point flare
  // calm (≥90%): the blurred flare holds still and only the unfiltered glow breathes, once per ring, swelling as a ring leaves
  const qs = Math.max(0, (k - 0.72) / 0.28)
  const quasar = qs > 0
    ? calm
      ? `<g opacity="${f2(qs)}"><circle cx="${CX}" cy="${CY}" r="${f1(diskOut * 0.75)}" fill="url(#qglow)" opacity="0.8"><animate attributeName="opacity" values="0.8;1;0.8" keyTimes="0;0.3;1" ${EASE2} dur="${RING_S}s" repeatCount="indefinite"/></circle><ellipse cx="${CX}" cy="${CY}" rx="${f1(diskOut * 1.6)}" ry="${f1(16 + rs * 0.09)}" fill="url(#spike)" opacity="0.9" filter="url(#soft2)"/></g>`
      : `<g opacity="${f2(qs)}"><circle cx="${CX}" cy="${CY}" r="${f1(diskOut * 0.75)}" fill="url(#qglow)"/><ellipse cx="${CX}" cy="${CY}" rx="${f1(diskOut * 1.6)}" ry="${f1(16 + rs * 0.09)}" fill="url(#spike)" filter="url(#soft2)"/><animate attributeName="opacity" values="${f2(qs * 0.8)};${f2(qs)};${f2(qs * 0.8)}" dur="2.2s" repeatCount="indefinite"/></g>`
    : ''

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice">
<defs>
<filter id="diskBlur" filterUnits="userSpaceOnUse" x="${f1(CX - diskOut * 1.4)}" y="${f1(CY - diskOut * 0.9)}" width="${f1(diskOut * 2.8)}" height="${f1(diskOut * 1.8)}"><feGaussianBlur stdDeviation="${f1(Math.max(2, rs * 0.1))}"/></filter>
<filter id="lensBlur" filterUnits="userSpaceOnUse" x="${f1(CX - diskOut * 1.2)}" y="${f1(CY - diskOut)}" width="${f1(diskOut * 2.4)}" height="${f1(diskOut * 2)}"><feGaussianBlur stdDeviation="${f1(Math.max(1.4, rs * 0.05))}"/></filter>
<filter id="soft" x="-40%" y="-150%" width="180%" height="400%"><feGaussianBlur stdDeviation="1.6"/></filter>
<filter id="soft2" x="-50%" y="-100%" width="200%" height="300%"><feGaussianBlur stdDeviation="6"/></filter>
<radialGradient id="spike" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffffff" stop-opacity="0.8"/><stop offset="0.25" stop-color="#dcecff" stop-opacity="0.35"/><stop offset="0.6" stop-color="#9fc4ff" stop-opacity="0"/></radialGradient>
<radialGradient id="knot" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffffff" stop-opacity="0.95"/><stop offset="1" stop-color="#cfe6ff" stop-opacity="0"/></radialGradient>
<clipPath id="nearHole"><path d="M${f1(CX - rs)} ${CY}A${f1(rs)} ${f1(rs)} 0 0 0 ${f1(CX + rs)} ${CY}Z"/></clipPath>
<clipPath id="jupClip"><circle r="10"/></clipPath>
<radialGradient id="sunBody" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fff4e4"/><stop offset="0.35" stop-color="#ffd2a0"/><stop offset="0.7" stop-color="#ff9a52"/><stop offset="0.9" stop-color="#f06a35"/><stop offset="1" stop-color="#d84a26"/></radialGradient>
<radialGradient id="corona" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffe2c0" stop-opacity="1"/><stop offset="0.38" stop-color="#ff9a5a" stop-opacity="0.55"/><stop offset="0.62" stop-color="#ff6a3a" stop-opacity="0.2"/><stop offset="1" stop-color="#e0402a" stop-opacity="0"/></radialGradient>
<linearGradient id="jupNight" x1="1" y1="0" x2="0" y2="0"><stop offset="0.4" stop-color="#05060f" stop-opacity="0"/><stop offset="0.6" stop-color="#05060f" stop-opacity="0.7"/><stop offset="1" stop-color="#05060f" stop-opacity="0.9"/></linearGradient>
<radialGradient id="dust" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#e8c898" stop-opacity="0.45"/><stop offset="1" stop-color="#e8c898" stop-opacity="0"/></radialGradient>
<radialGradient id="flareG" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffffff" stop-opacity="1"/><stop offset="0.35" stop-color="#ffd9a0" stop-opacity="0.6"/><stop offset="1" stop-color="#ff8a3a" stop-opacity="0"/></radialGradient>
<clipPath id="inHole"><circle cx="${CX}" cy="${CY}" r="${f1(rs)}"/></clipPath>
<clipPath id="outHole"><path clip-rule="evenodd" d="M0 0H${W}V${H}H0Z M${f1(CX - rs)} ${CY} a${f1(rs)} ${f1(rs)} 0 1 0 ${f1(rs * 2)} 0 a${f1(rs)} ${f1(rs)} 0 1 0 ${f1(-rs * 2)} 0Z"/></clipPath>
<linearGradient id="rim" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${hs[0]}" stop-opacity="0.95"/><stop offset="0.5" stop-color="${hs[1]}" stop-opacity="0.6"/><stop offset="1" stop-color="${hs[2]}" stop-opacity="0.22"/></linearGradient>
<radialGradient id="shock" cx="0.5" cy="0.5" r="0.5"><stop offset="0.72" stop-color="#fff3dd" stop-opacity="0"/><stop offset="0.93" stop-color="#fff3dd" stop-opacity="0.75"/><stop offset="1" stop-color="#fff3dd" stop-opacity="0"/></radialGradient>
<radialGradient id="deep" cx="0.5" cy="0.5" r="0.8"><stop offset="0" stop-color="#11143a"/><stop offset="0.6" stop-color="#080a22"/><stop offset="1" stop-color="#03040c"/></radialGradient>
<radialGradient id="galGlow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffd9a8" stop-opacity="0.55"/><stop offset="0.35" stop-color="#b48cff" stop-opacity="0.22"/><stop offset="1" stop-color="#5b6cff" stop-opacity="0"/></radialGradient>
<linearGradient id="disk" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${hs[0]}"/><stop offset="0.35" stop-color="${hs[1]}"/><stop offset="0.75" stop-color="${hs[2]}"/><stop offset="1" stop-color="${hs[3]}"/></linearGradient>
<linearGradient id="gas" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff9b52" stop-opacity="0"/><stop offset="1" stop-color="#ffd08a" stop-opacity="0.9"/></linearGradient>
<radialGradient id="cloudA" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#c58cff" stop-opacity="0.35"/><stop offset="1" stop-color="#c58cff" stop-opacity="0"/></radialGradient>
<radialGradient id="cloudB" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#7fc8ff" stop-opacity="0.3"/><stop offset="1" stop-color="#7fc8ff" stop-opacity="0"/></radialGradient>
<radialGradient id="starGlow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fff7e0" stop-opacity="0.9"/><stop offset="1" stop-color="#ffd08a" stop-opacity="0"/></radialGradient>
<radialGradient id="halo" cx="0.5" cy="0.5" r="0.5"><stop offset="0.35" stop-color="${mix('#ffb86b', '#dcecff', heat)}" stop-opacity="0.45"/><stop offset="1" stop-color="${mix('#ff7a2e', '#7fb2ff', heat)}" stop-opacity="0"/></radialGradient>
<radialGradient id="qglow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffffff" stop-opacity="0.55"/><stop offset="0.4" stop-color="#cfe6ff" stop-opacity="0.25"/><stop offset="1" stop-color="#7fb2ff" stop-opacity="0"/></radialGradient>
<linearGradient id="jetUp" gradientUnits="userSpaceOnUse" x1="0" y1="${CY}" x2="0" y2="${CY - 500}"><stop offset="0" stop-color="#eaf4ff" stop-opacity="0.95"/><stop offset="0.55" stop-color="#9fc4ff" stop-opacity="0.45"/><stop offset="1" stop-color="#7fa8ff" stop-opacity="0"/></linearGradient>
<linearGradient id="jetDown" gradientUnits="userSpaceOnUse" x1="0" y1="${CY}" x2="0" y2="${CY + 500}"><stop offset="0" stop-color="#eaf4ff" stop-opacity="0.95"/><stop offset="0.55" stop-color="#9fc4ff" stop-opacity="0.45"/><stop offset="1" stop-color="#7fa8ff" stop-opacity="0"/></linearGradient>
<radialGradient id="lobe" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#dcecff" stop-opacity="0.9"/><stop offset="0.5" stop-color="#9fbfff" stop-opacity="0.35"/><stop offset="1" stop-color="#7f9cff" stop-opacity="0"/></radialGradient>
<radialGradient id="flash" cx="0.5" cy="0.5" r="0.62"><stop offset="0" stop-color="#ffffff" stop-opacity="1"/><stop offset="0.25" stop-color="#fff1d6" stop-opacity="0.75"/><stop offset="0.6" stop-color="#ffd9a8" stop-opacity="0.18"/><stop offset="1" stop-color="#ffd9a8" stop-opacity="0"/></radialGradient>
<linearGradient id="jupB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8bf98"/><stop offset="0.18" stop-color="#f1e2c6"/><stop offset="0.3" stop-color="#b8875c"/><stop offset="0.42" stop-color="#efdcbc"/><stop offset="0.55" stop-color="#c4915f"/><stop offset="0.68" stop-color="#ead5b0"/><stop offset="0.82" stop-color="#b98a62"/><stop offset="1" stop-color="#d9c29e"/></linearGradient>
<radialGradient id="gasA" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#e0a8ff" stop-opacity="0.85"/><stop offset="0.6" stop-color="#b07cff" stop-opacity="0.4"/><stop offset="1" stop-color="#8a5cff" stop-opacity="0"/></radialGradient>
<radialGradient id="gasB" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#9fe6ff" stop-opacity="0.8"/><stop offset="0.6" stop-color="#5fb8ff" stop-opacity="0.35"/><stop offset="1" stop-color="#3f8fff" stop-opacity="0"/></radialGradient>
<linearGradient id="cometT" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#e8f7ff" stop-opacity="0.85"/><stop offset="0.4" stop-color="#9fd8ff" stop-opacity="0.35"/><stop offset="1" stop-color="#6fb8ff" stop-opacity="0"/></linearGradient>
<radialGradient id="cometG" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#e8f7ff" stop-opacity="0.9"/><stop offset="1" stop-color="#8fd0ff" stop-opacity="0"/></radialGradient>
<radialGradient id="coreG" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fff2cf" stop-opacity="0.85"/><stop offset="0.55" stop-color="#ffd27a" stop-opacity="0.5"/><stop offset="0.8" stop-color="#ffa64a" stop-opacity="0.18"/><stop offset="1" stop-color="#ff8a3a" stop-opacity="0"/></radialGradient>
<radialGradient id="brainG" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#e6f6ff" stop-opacity="0.8"/><stop offset="0.4" stop-color="#8fc8ff" stop-opacity="0.35"/><stop offset="1" stop-color="#6a7cff" stop-opacity="0"/></radialGradient>
<radialGradient id="flashCore" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffffff" stop-opacity="0.95"/><stop offset="0.5" stop-color="#ffe2b8" stop-opacity="0.45"/><stop offset="1" stop-color="#ffb86b" stop-opacity="0"/></radialGradient>
</defs>
<rect width="${W}" height="${H}" fill="url(#deep)"/>
${sky.join('')}
<ellipse cx="${CX}" cy="${CY}" rx="${f1(outerGlow)}" ry="${f1(outerGlow * TILT * 1.25)}" fill="url(#galGlow)" opacity="${f2(armGlow)}"/>
<g transform="translate(${CX} ${CY}) scale(1 ${TILT}) translate(${-CX} ${-CY})"><g><animateTransform attributeName="transform" type="rotate" from="0 ${CX} ${CY}" to="-360 ${CX} ${CY}" dur="720s" repeatCount="indefinite"/>${stars}${streams ? `<g filter="url(#soft)">${streams}</g>` : ''}</g></g>
${ctx ? ctxCore(ctx) : rain(k, rs, diskOut, r)}
${planet.back}
${star.back}
${cb.back}
${jet}
<circle cx="${CX}" cy="${CY}" r="${f1(diskOut * (1.15 + 0.45 * heat))}" fill="url(#halo)" opacity="${f2(0.2 + 0.4 * heat)}"/>
<g opacity="${f2(diskGlow)}" filter="url(#diskBlur)">${ring('far')}</g>
<g opacity="${f2(diskGlow)}" filter="url(#lensBlur)">${lensTop}${lensBot}</g>
${quasar}
${unstable(k, diskOut)}
${opts.burst || ctx?.worm ? burst().behind : ''}
<circle cx="${CX}" cy="${CY}" r="${f1(rs)}" fill="#000000"/>
<circle cx="${CX}" cy="${CY}" r="${f1(rs * 1.03)}" fill="none" stroke="url(#rim)" stroke-width="${f1(Math.max(1.2, rs * 0.03))}" filter="url(#soft)"/>
${planet.front}${star.front}
<g opacity="${f2(diskGlow)}" filter="url(#diskBlur)">${ring('near')}</g>
${cb.front}
${opts.burst || ctx?.worm ? burst().front : ''}
${ctx?.worm ? wormhole(ctx.worm, ctx.window, rs, calm) : ''}
</svg>`
}
