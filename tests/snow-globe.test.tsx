import { expect, test } from 'claude-code/testing'

const NOW_MS = 1795572200 * 1000

const BACKDROP = {
  plugin: 'snow-globe',
  component: 'Backdrop',
  props: { scene: 'snowglobe', plugin: 'snow-globe', glass: { blur: 18, tint: '#070816', opacity: 0.8 }, overrideColorScheme: 'dark' },
} as const

// A stand-in engine: a context window `percent` full, and an in-memory store.
function engine(on: any, opts: { percent: number }, draw: { isDrawn: boolean; reason?: string } = { isDrawn: true }) {
  const themes: unknown[] = []
  const store = new Map<string, unknown>()
  on('command.register', () => ({ value: { command: 'snowglobe' } }))
  on('theme.set', (_: unknown, e: unknown) => (themes.push(e), { value: { ...draw, requestId: 't1' } }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000, tokens: opts.percent * 2000, percent: opts.percent }, rateLimits: [] } }))
  on('store.get', (_: unknown, e: { key: string }) => ({ value: store.get(e.key) }))
  on('store.set', (_: unknown, e: { key: string; value: unknown }) => (store.set(e.key, e.value), { value: undefined }))
  on('clock.now', () => ({ value: NOW_MS }))
  on('clock.every', () => ({ value: undefined }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  return { themes, store }
}

const run = ($: any, args: string) => $.command.run({ command: 'snowglobe', args } as never)
const start = ($: any) => $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

async function svgOf($: any, surface: 'desktop' | 'mobile' = 'desktop') {
  const ui = await $.ui.mount({ ...BACKDROP, surface })
  const found = (await ui.find({ type: 'Svg' })) as { props?: { source?: string } } | undefined
  const json = JSON.stringify(found)
  await ui.unmount()
  return { json, source: found?.props?.source ?? '' }
}

test('a fresh install opens on the black hole, sized to the context fill', async ($, on) => {
  const { themes } = engine(on, { percent: 82 })
  await start($)
  expect(themes.length).toBe(1)
  // This build's theme shape: the scene is named by `scene`, the mode sits at the top level.
  const set = themes[0] as { backdrop?: Record<string, unknown>; overrideColorScheme?: string }
  expect(set.backdrop?.scene).toBe('snowglobe')
  expect(set.backdrop?.id).toBe(undefined)
  expect(set.overrideColorScheme).toBe('dark')
  expect(JSON.stringify(set)).toContain('#070816')
  for (const surface of ['desktop', 'mobile'] as const) {
    const { json } = await svgOf($, surface)
    expect(json).toContain('black hole')
    expect(json).toContain('82% full')
  }
})

test('the black hole eats the galaxy as the window fills: far fewer stars at 90% than at 10%', async ($, on) => {
  const opts = { percent: 10 }
  engine(on, opts)
  const count = async () => {
    await start($)
    const { json } = await svgOf($)
    expect(json).toContain('black hole')
    return (json.match(/h0/g) ?? []).length // each star is one zero-length segment
  }
  const early = await count()
  opts.percent = 90
  const late = await count()
  expect(late).toBeLessThan(early / 3)
})

test('/snowglobe snow and reef switch scenes, re-theme, and the choice is saved', async ($, on) => {
  const { themes, store } = engine(on, { percent: 65 })
  await start($)
  const reef = await run($, 'reef')
  expect(JSON.stringify(reef)).toContain('Reef on')
  expect((await svgOf($)).json).toContain('coral reef')
  expect(JSON.stringify(themes[themes.length - 1])).toContain('#06283f')
  expect(store.get('scene')).toBe('reef')
  const snow = await run($, 'snow')
  expect(JSON.stringify(snow)).toContain('Snow globe on')
  expect((await svgOf($)).json).toContain('snow globe')
  const space = await run($, 'galaxy')
  expect(JSON.stringify(space)).toContain('Black hole on')
  expect(store.get('scene')).toBe('space')
})

test('a saved choice is used at the next session start', async ($, on) => {
  const { store } = engine(on, { percent: 30 })
  store.set('scene', 'reef')
  await start($)
  expect((await svgOf($)).json).toContain('coral reef')
})

test('/snowglobe off clears the theme and stays off at the next start', async ($, on) => {
  let cleared = 0
  const { themes, store } = engine(on, { percent: 20 })
  on('theme.clear', () => (cleared++, { value: { isDrawn: false, reason: 'cleared' } }))
  await start($)
  const off = await run($, 'off')
  expect(cleared).toBe(1)
  expect(JSON.stringify(off)).toContain('put away')
  expect(store.get('scene')).toBe('off')
  const before = themes.length
  await start($)
  expect(themes.length).toBe(before) // nothing re-themed
})

test('the snowman builds in stages as the window fills', async ($, on) => {
  const stages: Array<[number, boolean, boolean, boolean]> = [
    // percent, has a body, has a face (cheeks), has a hat + scarf
    [35, false, false, false],
    [45, true, false, false],
    [80, true, true, false],
    [92, true, true, true],
  ]
  const opts = { percent: 0 }
  const { store } = engine(on, opts)
  store.set('scene', 'snow')
  for (const [p, body, face, hat] of stages) {
    opts.percent = p
    await start($)
    const { json } = await svgOf($)
    expect(json.includes('rx=\\"70\\" ry=\\"12\\"')).toBe(body)
    expect(json.includes('ff9fb1')).toBe(face)
    expect(json.includes('#e8505b')).toBe(hat)
  }
})

test('every scene at every fill stays under the app\'s 131,072-character backdrop limit', async ($, on) => {
  const opts = { percent: 0 }
  const { store } = engine(on, opts)
  for (const scene of ['space', 'snow', 'reef']) {
    store.set('scene', scene)
    for (const pct of [0, 10, 40, 80, 90, 95, 100]) {
      opts.percent = pct
      await start($)
      const { source } = await svgOf($) // throws if the engine refuses the tree
      expect(source.length).toBeGreaterThan(0)
      expect(source.length).toBeLessThan(131072)
    }
  }
})

test('a backdrop the app cannot draw is said on the status line, never silently dropped', async ($, on) => {
  engine(on, { percent: 10 }, { isDrawn: false, reason: 'no backdrop on this surface' })
  const statuses: unknown[] = []
  on('ui.status', (_: unknown, e: unknown) => (statuses.push(e), { value: undefined }))
  await start($)
  expect(JSON.stringify(statuses)).toContain('no backdrop on this surface')
})

// ── The black hole is fed by this session's real context ──
const SPACE = { ...BACKDROP, surface: 'desktop' as const }
const rOf = (svg: string, fillRef: string) => [...svg.matchAll(new RegExp(`<circle r="([0-9.]+)" fill="${fillRef}"`, 'g'))].map(m => Number(m[1]))
async function spaceScene($: any, on: any, more: () => void, percent = 20) {
  engine(on, { percent })
  more()
  await start($)
}

test('each real item becomes exactly one body of its kind, sized by the cube root of its tokens', async ($, on) => {
  const answers: Record<string, unknown> = {
    Read: { result: { type: 'text', file: { content: 'x' } }, text: 'a'.repeat(32000) }, // 8,000 tokens → planet
    Bash: { result: { stdout: 'b' }, text: 'b'.repeat(4000) }, // 1,000 tokens → dust
    WebFetch: { result: { bytes: 1 }, text: 'w'.repeat(8000) }, // 2,000 tokens → gas
  }
  ;(on as any)('prompt.submit', (_: unknown, e: unknown) => e)
  await spaceScene($, on, () => (on as any)('tool.call', (_: unknown, e: { tool: string; file_path?: string }) =>
    e.tool === 'Read' && e.file_path?.endsWith('.png')
      ? { result: { type: 'image', file: { base64: 'x', type: 'image/png' } }, text: '' } // image → star, 1,600 tokens
      : answers[e.tool]))
  await $.tool.call({ tool: 'Read', file_path: '/repo/a.ts' })
  await $.tool.call({ tool: 'Read', file_path: '/tmp/shot.png' })
  await $.tool.call({ tool: 'WebFetch', url: 'https://example.com', prompt: 'p' })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.prompt.submit({ text: 'c'.repeat(400) } as never) // 100 tokens → comet
  await $.prompt.submit({ text: 'queued notice', isMeta: true } as never) // queued by the app → no comet
  const { json } = await svgOf($)
  const svg = json.replace(/\\"/g, '"')
  const planets = rOf(svg, 'url\\(#jupB\\)')
  const stars = rOf(svg, 'url\\(#sunBody\\)')
  const dust = rOf(svg, 'url\\(#dust\\)').map(r => r / 1.35)
  const comets = rOf(svg, '#f2fbff')
  const gas = [...svg.matchAll(/<ellipse rx="([0-9.]+)" ry="[0-9.]+" fill="url\(#gasA\)"/g)].map(m => Number(m[1]) / 1.25)
  expect([planets.length, stars.length, gas.length, dust.length, comets.length]).toEqual([1, 1, 1, 1, 1])
  // radius ∝ tokens^(1/3): planet 8,000 vs dust 1,000 = 2.0×; gas 2,000 vs dust = 1.26×; star 1,600 vs dust = 1.17×; comet 100 vs dust = 0.464×
  const near = (a: number, b: number) => Math.abs(a / b - 1) < 0.03
  expect(near(planets[0]! / dust[0]!, 2)).toBe(true)
  expect(near(gas[0]! / dust[0]!, Math.cbrt(2))).toBe(true)
  expect(near(stars[0]! / dust[0]!, Math.cbrt(1.6))).toBe(true)
  expect(near(comets[0]! / dust[0]!, Math.cbrt(0.1))).toBe(true)
  expect(svg).toContain('5 falling in now')
})

test('a manual compaction opens the wormhole and carries the summary and both memory writes out of the hole', async ($, on) => {
  await spaceScene($, on, () => {
    on('tool.call', () => ({ result: { ok: true }, text: 'ok' }))
    on('session.compact', () => ({ messages: [{ role: 'user', text: 'This session is being continued from a previous conversation. ' + 's'.repeat(12000), toolUses: [] }], tokensBefore: 150000, tokensAfter: 30000 }))
  })
  await $.tool.call({ tool: 'Write', file_path: '/home/me/.claude/projects/p/memory/a.md', content: 'm'.repeat(2000) })
  await $.tool.call({ tool: 'Edit', file_path: '/home/me/.claude/projects/p/memory/b.md', old_string: 'a', new_string: 'n'.repeat(1000) })
  await $.tool.call({ tool: 'Write', file_path: '/repo/not-memory.ts', content: 'z'.repeat(5000) })
  await $.session.compact({ trigger: 'manual', messages: [{ role: 'user', text: 'old', toolUses: [] }] } as never)
  const { json } = await svgOf($)
  const svg = json.replace(/\\"/g, '"')
  const summary = rOf(svg, '#fff6e2')
  const memory = rOf(svg, '#8fe3ff')
  expect(summary.length + memory.length).toBe(3)
  expect(memory.length).toBe(2)
  // the summary (~3,016 tokens) vs the memory files (500 and 250 tokens): cube-root sizes
  const big = Math.max(...memory)
  expect(Math.abs(summary[0]! / big / Math.cbrt(3016 / 500) - 1) < 0.05).toBe(true)
  expect(svg).toContain('url(#brainG)')
  expect(svg).toContain('0 falling in now')
})

// ── From 90% the hole is gigantic and unstable, but calm and cheap to draw ──
// A tag walk of the SVG (no DOM here): an animation element inside a filtered element, or a filtered element that is (or sits
// inside) an animated one, makes the app re-blur it every frame.
type Tag = { tag: string; attrs: string; kids: Tag[]; up: Tag | null }
const ANIM = /^(animate|animateMotion|animateTransform|set)$/
function tagTree(svg: string): Tag {
  const root: Tag = { tag: '#root', attrs: '', kids: [], up: null }
  let cur = root
  for (const m of svg.matchAll(/<(\/?)([A-Za-z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g)) {
    const [, close, tag, attrs, self] = m
    if (close) {
      if (cur.tag !== tag) throw new Error(`</${tag}> closes <${cur.tag}>`)
      cur = cur.up!
      continue
    }
    const node: Tag = { tag: tag!, attrs: attrs ?? '', kids: [], up: cur }
    cur.kids.push(node)
    if (!self) cur = node
  }
  if (cur !== root) throw new Error(`<${cur.tag}> never closed`)
  return root
}
function filterOnAnimated(svg: string): string[] {
  const out: string[] = []
  const walk = (n: Tag, filteredAbove: boolean, animatedAbove: boolean) => {
    const f = /\sfilter="/.test(n.attrs)
    const a = n.kids.some(k => ANIM.test(k.tag))
    if (ANIM.test(n.tag) && filteredAbove) out.push(`<${n.tag}> inside a filtered element`)
    if (f && (a || animatedAbove)) out.push(`filtered <${n.tag}${n.attrs.slice(0, 50)}> moves`)
    for (const k of n.kids) walk(k, filteredAbove || f, animatedAbove || a)
  }
  walk(tagTree(svg), false, false)
  return out
}

test('the filter check catches a blurred shape that moves (control)', () => {
  expect(filterOnAnimated('<svg><g filter="url(#soft2)"><circle r="2"><animate attributeName="r" values="1;2" dur="1s"/></circle></g></svg>').length).toBe(1)
  expect(filterOnAnimated('<svg><g><animateTransform attributeName="transform" type="rotate" from="0" to="9" dur="9s"/><path d="M0 0" filter="url(#soft)"/></g></svg>').length).toBe(1)
  expect(filterOnAnimated('<svg><path d="M0 0" filter="url(#soft)"/><circle r="2"><animate attributeName="r" values="1;2" dur="1s"/></circle></svg>')).toEqual([])
})

test('at 95% the hole is unstable but calm: nothing animated is blurred, one slow ring at a time, under the size limit', async ($, on) => {
  const kinds: Record<string, unknown> = {
    Read: { result: { type: 'text', file: { content: 'x' } }, text: 'a'.repeat(9000) },
    Bash: { result: { stdout: 'b' }, text: 'b'.repeat(3000) },
    WebFetch: { result: { bytes: 1 }, text: 'w'.repeat(12000) },
    Write: { result: { ok: true }, text: 'ok' },
  }
  await spaceScene($, on, () => {
    ;(on as any)('tool.call', (_: unknown, e: { tool: string; file_path?: string }) =>
      e.tool === 'Read' && e.file_path?.endsWith('.png') ? { result: { type: 'image', file: { base64: 'x', type: 'image/png' } }, text: '' } : kinds[e.tool])
    ;(on as any)('prompt.submit', (_: unknown, e: unknown) => e)
    on('turn.complete', () => ({ text: '' }))
    on('session.compact', () => ({ messages: [{ role: 'user', text: 'This session is being continued from a previous conversation. ' + 's'.repeat(20000), toolUses: [] }], tokensBefore: 190000, tokensAfter: 40000 }))
  }, 95)
  // every kind of body, last turn's torn and this turn's arriving, well past the 60 drawn
  const turn = async () => {
    for (let i = 0; i < 9; i++) {
      await $.tool.call({ tool: 'Read', file_path: `/repo/f${i}.ts` })
      await $.tool.call({ tool: 'Read', file_path: `/tmp/shot${i}.png` })
      await $.tool.call({ tool: 'WebFetch', url: 'https://example.com', prompt: 'p' })
      await $.tool.call({ tool: 'Bash', command: 'ls' })
      await $.prompt.submit({ text: 'c'.repeat(400) } as never)
    }
  }
  await turn()
  await $.turn.complete({ answer: 'done', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  await turn()
  const scenes = [(await svgOf($)).source]
  // then a compaction while the fill still reads 95%: the flash and the wormhole play over the unstable hole
  for (let i = 0; i < 30; i++) await $.tool.call({ tool: 'Write', file_path: `/home/me/.claude/projects/p/memory/n${i}.md`, content: 'm'.repeat(3000) })
  await $.session.compact({ trigger: 'manual', messages: [{ role: 'user', text: 'old', toolUses: [] }] } as never)
  scenes.push((await svgOf($)).source)
  // the bodies a blur used to sit on are really there (gas clouds, comets and torn tails all move), then the wormhole
  expect(scenes[0]).toContain('url(#gasA)')
  expect(scenes[0]).toContain('url(#cometT)')
  expect((scenes[0]!.match(/<animateMotion path="[^"]*" dur="(50|70)s"/g) ?? []).length).toBe(60) // 60 drawn, every one moving
  expect((scenes[0]!.match(/dur="50s"/g) ?? []).length).toBeGreaterThan(0) // last turn's, torn
  expect((scenes[0]!.match(/dur="70s"/g) ?? []).length).toBeGreaterThan(0) // this turn's, arriving
  expect(scenes[1]).toContain('url(#brainG)')
  for (const svg of scenes) {
    expect(svg.length).toBeGreaterThan(0)
    expect(svg.length).toBeLessThan(131072)
    expect(filterOnAnimated(svg)).toEqual([])
    expect(svg).toContain('id="unstable"') // the marker: still gigantic and unstable
    // one ring, on one slow clock, that eases in from nothing (a redraw can never pop a bright ring in)
    const unstable = svg.slice(svg.indexOf('<g id="unstable"'), svg.indexOf('</g></g>', svg.indexOf('<g id="unstable"')))
    expect((unstable.match(/<animateTransform/g) ?? []).length).toBe(1)
    expect((unstable.match(/begin="/g) ?? []).length).toBe(0)
    const durs = [...unstable.matchAll(/dur="([0-9.]+)s"/g)].map(m => Number(m[1]))
    expect(durs.every(d => d >= 3 && d <= 4)).toBe(true)
    const fades = [...unstable.matchAll(/attributeName="stroke-opacity" values="([^"]+)"/g)].map(m => m[1]!.split(';').map(Number))
    expect(fades.length).toBeGreaterThan(0)
    expect(fades.every(v => v[0] === 0 && v[v.length - 1] === 0 && Math.max(...v) <= 0.15)).toBe(true)
  }
})

test('below 90% the hole is not yet unstable', async ($, on) => {
  await spaceScene($, on, () => {}, 85)
  expect((await svgOf($)).source).not.toContain('id="unstable"')
})
