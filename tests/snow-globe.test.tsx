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
    for (const pct of [0, 10, 40, 80, 100]) {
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
