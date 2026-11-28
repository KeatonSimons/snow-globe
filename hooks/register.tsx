import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { SceneKind } from '../types'
import { sceneSvg } from './scene'
import { spaceSvg } from './space'
import { reefSvg } from './reef'
import { addBody, classify, compacted, emptyLedger, endTurn, estTokens, noteWrite, summaryTokens, view, type Ledger } from './ledger'

// A living backdrop for the Claude desktop app whose scene changes as this conversation's context window fills.
// Three scenes:
//   space: a supermassive black hole at the heart of a galaxy, fed by what this conversation actually loads (the default)
//   snow:  snow piles up in a snow globe and a snowman builds himself
//   reef:  a coral reef grows and fills with fish
// /snowglobe space | snow | reef | off picks one. The choice is kept in the mod's own store, so it lasts across sessions,
// and "off" stays off.

const BACKDROP = 'snowglobe'
const RETRY_EVERY_MS = 20 * 1000
const KINDS: readonly SceneKind[] = ['space', 'snow', 'reef']
const DEFAULT: SceneKind = 'space'
const TINT: Record<SceneKind, string> = { snow: '#0f1c36', space: '#070816', reef: '#06283f' }

const fill = atom({ plugin: 'snow-globe', key: 'fill' } as const, null)
const kind = atom({ plugin: 'snow-globe', key: 'kind' } as const, DEFAULT as SceneKind)
// What this session has loaded into its context window: one body per item (see ledger.ts).
const ledger = atom({ plugin: 'snow-globe', key: 'ledger' } as const, null, { shape: 'ledger-1' })
const led = async ($: EngineInterface, fn: (l: Ledger) => Ledger) => update($, ledger, l => fn(l ?? emptyLedger()))

// The black hole only watches: it must never break a session. Every ledger hook observes, returns the result untouched,
// and a failure is said once on the status line.
let toldFailure = false
function viewerFailed($: EngineInterface, where: string, err: unknown) {
  if (toldFailure) return
  toldFailure = true
  try { $.ui.status(`Black hole: couldn't record ${where} (${err instanceof Error ? err.message.slice(0, 60) : 'error'}); the scene may lag`) } catch { /* nothing more to do */ }
}
// The fixed instructions (system prompt, tools, MCP tools, CLAUDE.md and memory files): every used row of /context but Messages.
async function readCore($: EngineInterface) {
  try {
    const u = await $.session.usage({ breakdown: 'summary' } as never) as { context?: { breakdown?: { categories?: { name: string; tokens: number; kind: string }[]; totalTokens?: number; rawMaxTokens?: number } } }
    const b = u?.context?.breakdown
    if (!b?.categories) return
    const core = b.categories.filter(c => c.kind === 'used' && !/^messages$/i.test(c.name)).reduce((s, c) => s + (c.tokens || 0), 0)
    await led($, l => ({ ...l, core, used: b.totalTokens ?? l.used, window: b.rawMaxTokens ?? l.window }))
  } catch (err) { viewerFailed($, 'the /context breakdown', err) }
}

type Choice = SceneKind | 'off'
// What this module last put on screen. A reload starts it over, so the first read always applies.
let applied: Choice | null = null
// After a compaction the black hole collapses in a flash and starts anew, shown for 40 s.
let burstUntil = 0

async function setTheme($: EngineInterface, k: SceneKind) {
  // Current builds name the scene with `scene` and take the color-scheme override at the top level. Some older builds
  // want `id` and `colorScheme` inside `backdrop` and refuse the new keys, so try the new shape first and fall back.
  // The first real reason is the one reported; the status line clears the moment the backdrop draws, and a
  // not-drawn result is retried every 20 seconds.
  let result: { isDrawn: boolean; reason?: string } | null = null
  let why: string | undefined
  try {
    result = await $.theme.set({ backdrop: { scene: BACKDROP, glass: { blur: 18, tint: TINT[k], opacity: 0.8 } }, overrideColorScheme: 'dark' })
    why = result?.reason
  } catch (err) {
    why = err instanceof Error ? err.message : String(err)
  }
  if (!result || !result.isDrawn) {
    try {
      const old = await $.theme.set({ backdrop: { id: BACKDROP, glass: { blur: 18, tint: TINT[k], opacity: 0.8 }, colorScheme: 'dark' } } as never) as { isDrawn: boolean; reason?: string }
      if (old?.isDrawn) result = old
      else why = why ?? old?.reason
    } catch (err) {
      why = why ?? (err instanceof Error ? err.message : String(err))
    }
  }
  if (result?.isDrawn) {
    $.ui.status(undefined)
    return result
  }
  // Say why when the app reports it can't draw the backdrop here, rather than failing silently.
  $.ui.status(`Backdrop not drawn yet: ${why ?? 'unknown reason'} (retrying)`)
  return { isDrawn: false, reason: why }
}

async function readChoice($: EngineInterface): Promise<Choice> {
  try {
    const saved = await $.store.get('scene')
    if (saved === 'off') return 'off'
    if (typeof saved === 'string' && (KINDS as readonly string[]).includes(saved)) return saved as SceneKind
  } catch { /* an unreadable store falls back to the default scene */ }
  return DEFAULT
}

async function saveChoice($: EngineInterface, choice: Choice) {
  try {
    await $.store.set('scene', choice)
  } catch (err) {
    $.ui.toast(`Backdrop: couldn't save your choice (${err instanceof Error ? err.message : 'error'}); it lasts until the next restart`)
  }
}

// Returns whether the chosen backdrop is on screen (true for 'off' once cleared).
async function applyChoice($: EngineInterface, choice: Choice): Promise<boolean> {
  if (choice === applied) return true
  if (choice === 'off') {
    await $.theme.clear()
    $.ui.status(undefined)
  } else {
    await update($, kind, () => choice)
    const drawn = await setTheme($, choice)
    if (!drawn.isDrawn) return false // leave `applied` unset so the next try runs again
  }
  applied = choice
  return true
}

const SCENE_WORDS: Record<SceneKind, (pct: number | null) => string> = {
  snow: pct => `Snow globe on. The conversation is ${pct ?? 0}% full, so the snow is ${pct == null ? 'just a dusting' : pct < 40 ? 'still shallow' : pct < 75 ? 'piling up, and a snowman is building' : 'deep, and the snowman is nearly done (time to compact soon)'}.`,
  space: pct => `Black hole on. The conversation is ${pct ?? 0}% full, so the hole is ${pct == null || pct < 30 ? 'small, at the heart of a full galaxy' : pct < 70 ? 'feeding, and the galaxy is thinning' : pct < 90 ? 'huge, with quasar jets, and little of the galaxy is left' : 'all that is left: the galaxy is gone (time to compact, and it starts anew)'}.`,
  reef: pct => `Reef on. The conversation is ${pct ?? 0}% full, so the reef is ${pct == null || pct < 30 ? 'just starting to grow' : pct < 70 ? 'growing, with more fish and a sea turtle' : 'in full bloom, and a whale is passing (time to compact soon)'}.`,
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'snowglobe',
      description: 'Backdrop: space (black hole), snow, reef, or off',
      argumentHint: '[space|snow|reef|off]',
    })
    applied = null
    await applyChoice($, await readChoice($))
    const usage = await $.session.usage()
    await update($, fill, () => usage.context.percent ?? null)
    try {
      const c = usage.context as { tokens?: number; window?: number }
      await led($, l => ({ ...l, used: c.tokens ?? l.used, window: c.window ?? l.window, measuredId: l.nextId }))
    } catch (err) { viewerFailed($, 'the window size', err) }
    await readCore($)
    // A reload runs session.start again and drops the old timer, so it is never doubled.
    // If the app could not draw the backdrop yet, this tries again.
    $.clock.every(RETRY_EVERY_MS, async () => applyChoice($, await readChoice($)))
    return next(e)
  })

  // Pushed after every turn: the scene moves with the context window.
  on('session.measure', async ($, e, next) => {
    if (e.changed.includes('context')) {
      const prev = await read($, fill)
      const now = e.context.percent ?? null
      // A drop of 25+ points with no compaction seen (a /clear, say) still flashes and starts the hole anew.
      const l = await read($, ledger)
      const t = await $.clock.now()
      const sawCompact = l?.worm != null && t - l.worm.at < 60_000
      if (prev != null && now != null && prev - now >= 25 && !sawCompact) {
        burstUntil = t + 40_000
        // the old items are gone: keep only what is still true (the core, the window)
        try { await led($, x => ({ ...emptyLedger(), core: x.core, window: x.window, turn: x.turn, nextId: x.nextId, measuredId: x.nextId })) } catch (err) { viewerFailed($, 'a cleared window', err) }
      }
      await update($, fill, () => now)
      try {
        const c = e.context as { tokens?: number; window?: number }
        if (typeof c.tokens === 'number') await led($, x => ({ ...x, used: c.tokens!, window: c.window ?? x.window, measuredId: x.nextId }))
      } catch (err) { viewerFailed($, 'the window fill', err) }
    }
    return next(e)
  })

  // A turn ends: last turn's items cross into the hole.
  on('turn.complete', async ($, e, next) => {
    try { await led($, endTurn) } catch (err) { viewerFailed($, 'the end of a turn', err) }
    return next(e)
  })

  // Every tool result that lands in the main conversation's context becomes one body. Observe only: the call runs untouched.
  on('tool.call', async ($, e, next) => {
    const r = await next(e)
    try {
      const ev = e as unknown as Record<string, unknown> & { tool: string; agentId?: string }
      if (!ev.agentId && r.deny === undefined) {
        const c = classify(ev.tool, ev, (r as { result?: unknown }).result, r.text)
        const path = typeof ev.file_path === 'string' ? ev.file_path : ''
        const wrote = ev.tool === 'Write' ? String(ev.content ?? '') : ev.tool === 'Edit' ? String(ev.new_string ?? '') : ''
        await led($, l => {
          const x = addBody(l, c.kind, c.tokens, c.label)
          return path && wrote && !r.isError ? noteWrite(x, path, wrote.length, ev.tool === 'Write') : x
        })
      }
    } catch (err) { viewerFailed($, 'a tool result', err) }
    return r
  })

  // Your typed message is a comet (pastes expanded). Messages the app queued itself (isMeta) are not yours and make none.
  on('prompt.submit', async ($, e, next) => {
    try {
      const ev = e as unknown as { text?: string; isMeta?: true }
      if (!ev.isMeta && ev.text) await led($, l => addBody(l, 'comet', estTokens(ev.text!.length), 'your message'))
    } catch (err) { viewerFailed($, 'your message', err) }
    return next(e)
  })

  // A real compaction: the hole flashes, and a wormhole carries the summary and this session's memory writes out of it.
  on('session.compact', async ($, e, next) => {
    const r = await next(e)
    try {
      if (e.trigger !== 'precompute' && !e.agentId && r && !r.skip && r.messages) {
        const summary = summaryTokens(r.messages)
        const at = await $.clock.now()
        await led($, l => compacted(l, at, summary, r.tokensAfter ?? null))
        burstUntil = at + 40_000
      }
    } catch (err) { viewerFailed($, 'the compaction', err) }
    return r
  })

  on('command.run', { command: 'snowglobe' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()
    if (arg === 'off') {
      await saveChoice($, 'off')
      await applyChoice($, 'off')
      return { text: 'Backdrop put away, and it stays away after a restart. /snowglobe space, snow or reef brings one back.' }
    }
    const pick: SceneKind = (KINDS as readonly string[]).includes(arg)
      ? (arg as SceneKind)
      : arg === 'galaxy' || arg === 'blackhole' || arg === 'black hole'
        ? 'space'
        : arg === 'ocean' || arg === 'underwater'
          ? 'reef'
          : (await read($, kind)) ?? DEFAULT
    await saveChoice($, pick)
    applied = null
    const shown = await applyChoice($, pick)
    const pct = await read($, fill)
    // Never claim a scene is on when the app has not drawn it.
    if (!shown) return { text: `Saved: ${pick}. The app has not drawn the backdrop yet; it retries every 20 seconds, and the status line says why.` }
    return { text: SCENE_WORDS[pick](pct) }
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    const named = (e.props as { scene?: string; id?: string }).scene ?? (e.props as { id?: string }).id
    if (e.props.plugin !== 'snow-globe' || named !== BACKDROP) return next(e)
    if (e.surface !== 'desktop' && e.surface !== 'mobile') return next(e)
    const { Box, Svg } = $.ui.resolve(e as typeof e & { surface: 'desktop' })
    const pct = await read($, fill)
    const k = (await read($, kind)) ?? DEFAULT
    const step = pct == null ? null : Math.round(pct / 5) * 5
    const burst = k === 'space' && (await $.clock.now()) < burstUntil
    const l = k === 'space' ? await read($, ledger) : null
    const ctx = l ? view(l, await $.clock.now()) : undefined
    let svg = k === 'space' ? spaceSvg(step, { burst, ctx }) : k === 'reef' ? reefSvg(step) : sceneSvg(step)
    if (k === 'space' && svg.length > 128_000) svg = spaceSvg(step, { burst, ctx, lite: true }) // stay under the app's 131,072-char limit
    if (k === 'space' && svg.length > 128_000 && ctx) svg = spaceSvg(step, { burst, ctx: { ...ctx, bodies: ctx.bodies.slice(-20) }, lite: true })
    const alt =
      k === 'space'
        ? `A supermassive black hole at the heart of a galaxy, fed by what this conversation has loaded: files are planets, images are stars, web pages are gas clouds, other tool output is dust, your messages are comets${ctx ? ` (${ctx.bodies.length} falling in now)` : ''}. The conversation is ${pct ?? 0}% full.`
        : k === 'reef'
          ? `An underwater coral reef with fish. It grows as this conversation fills; the conversation is ${pct ?? 0}% full.`
          : `A snow globe at night: a little cabin, pine trees and falling snow. The snow on the ground is ${pct ?? 0}% deep, as full as this conversation.`
    return (
      <Box width="100%" height="100%">
        <Svg source={svg} alt={alt} isInteractive />
      </Box>
    )
  })
}
