import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { SceneKind } from '../types'
import { sceneSvg } from './scene'
import { spaceSvg } from './space'
import { reefSvg } from './reef'

// A living backdrop for the Claude desktop app whose scene changes as this conversation's context window fills.
// Three scenes:
//   space: a supermassive black hole at the heart of a galaxy grows and eats the galaxy, then starts anew (the default)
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

type Choice = SceneKind | 'off'
// What this module last put on screen. A reload starts it over, so the first read always applies.
let applied: Choice | null = null
// After a compaction (the window drops by 25+ points) the black hole collapses in a flash and starts anew, shown for 40 s.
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
      if (prev != null && now != null && prev - now >= 25) burstUntil = (await $.clock.now()) + 40_000
      await update($, fill, () => now)
    }
    return next(e)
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
    const svg = k === 'space' ? spaceSvg(step, { burst }) : k === 'reef' ? reefSvg(step) : sceneSvg(step)
    const alt =
      k === 'space'
        ? `A supermassive black hole at the heart of a galaxy. It grows as this conversation fills; the conversation is ${pct ?? 0}% full.`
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
