// The ledger of what this session has put into its context window, so the black hole is fed by the real items: each one
// falls in as a body, and at a compaction the summary and the memory files written this session ride a wormhole out.
// Pure: no engine calls, so every rule here is tested directly.
//
// Mapping:  file read / Grep / Glob → planet · image / screenshot → star · web page / search → gas cloud ·
// Bash and every other tool → dust · your typed message → comet · system prompt + tools + CLAUDE.md + memory → the galactic core.
// Tokens: the API gives category totals only, so each item is ESTIMATED as chars / 4 of what the model read; an image counts
// IMAGE_TOKENS (a fixed estimate). Size ∝ tokens^(1/3), so volume ∝ tokens, one scale for every body and for the hole.

export type BodyKind = 'planet' | 'star' | 'gas' | 'dust' | 'comet'
export type Body = { id: number; kind: BodyKind; tokens: number; turn: number; label: string }
export type WormBody = { kind: 'summary' | 'memory'; tokens: number; label: string }
export type Ledger = {
  turn: number // turns completed this session
  nextId: number
  bodies: Body[] // still falling in (this turn and the last); older ones are inside the hole
  log: { kind: BodyKind; tokens: number }[] // every item that entered, newest last (capped)
  swallowed: number // estimated tokens of items already inside the hole
  core: number // tokens of the fixed instructions (system prompt, tools, memory files…), from the /context breakdown
  used: number | null // tokens in the window, measured by the engine
  measuredId: number // bodies with an id below this were already counted in `used` when it was measured
  window: number | null // the window, in tokens
  written: { path: string; tokens: number }[] // memory files written this session (they go through the wormhole)
  worm: { at: number; bodies: WormBody[]; after: number | null } | null // the last compaction
}

export const IMAGE_TOKENS = 1600
export const MAX_DRAWN = 60
const LOG_CAP = 400
export const estTokens = (chars: number) => Math.max(1, Math.round(chars / 4))

export const emptyLedger = (): Ledger => ({ turn: 0, nextId: 1, bodies: [], log: [], swallowed: 0, core: 0, used: null, measuredId: 1, window: null, written: [], worm: null })

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|heic|bmp|tiff?)$/i
const WEB_TOOL = /^(WebFetch|WebSearch)$|^mcp__.*(fetch|web_?search|browse|navigate|get_page|read_page)/i
const FILE_TOOL = /^(Read|Grep|Glob|NotebookRead|LS)$/

// How many image blocks a tool result carries (a Read of a PNG, a computer-use screenshot, an MCP image block).
export function countImages(result: unknown): number {
  if (!result || typeof result !== 'object') return 0
  const r = result as { type?: unknown; content?: unknown; file?: { type?: unknown } }
  if (r.type === 'image') return 1
  let n = 0
  if (Array.isArray(r.content)) for (const b of r.content) if (b && typeof b === 'object' && (b as { type?: unknown }).type === 'image') n++
  if (Array.isArray(result)) for (const b of result) if (b && typeof b === 'object' && (b as { type?: unknown }).type === 'image') n++
  return n
}

export function classify(tool: string, input: Record<string, unknown>, result: unknown, text: string | undefined): { kind: BodyKind; tokens: number; label: string } {
  const path = typeof input.file_path === 'string' ? input.file_path : typeof input.path === 'string' ? input.path : ''
  const images = countImages(result) || (tool === 'Read' && IMAGE_EXT.test(path) ? 1 : 0)
  const chars = (text ?? '').length
  const label = (path || (typeof input.url === 'string' ? input.url : '') || (typeof input.command === 'string' ? input.command : '') || tool).slice(0, 80)
  if (images > 0) { // a real image block only: a tool merely NAMED screenshot or zoom is not an image
    const tokens = images * IMAGE_TOKENS + (tool !== 'Read' && chars > 0 ? estTokens(chars) : 0)
    return { kind: 'star', tokens, label }
  }
  // a subagent sent to the web (web-fetch, a researcher) brings a web page back: a gas cloud too
  const webAgent = (tool === 'Agent' || tool === 'Task') && /web|fetch|research|search/i.test(String(input.subagent_type ?? ''))
  const kind: BodyKind = FILE_TOOL.test(tool) ? 'planet' : WEB_TOOL.test(tool) || webAgent ? 'gas' : 'dust'
  return { kind, tokens: estTokens(chars), label }
}

// A file under a Claude memory folder (~/.claude/projects/<project>/memory/): it rides the wormhole at the next compaction.
const MEMORY_PATH = /\/\.claude[^/]*\/projects\/[^/]+\/memory\//
export const isMemoryPath = (p: string) => MEMORY_PATH.test(p)

export function addBody(l: Ledger, kind: BodyKind, tokens: number, label: string): Ledger {
  const b: Body = { id: l.nextId, kind, tokens, turn: l.turn, label }
  const log = [...l.log, { kind, tokens }]
  return { ...l, nextId: l.nextId + 1, bodies: [...l.bodies, b], log: log.length > LOG_CAP ? log.slice(-LOG_CAP) : log }
}

// A turn ends: items from two turns ago have crossed in and now live only as hole mass.
export function endTurn(l: Ledger): Ledger {
  const turn = l.turn + 1
  const keep = l.bodies.filter(b => turn - b.turn < 2)
  const gone = l.bodies.filter(b => turn - b.turn >= 2).reduce((s, b) => s + b.tokens, 0)
  return { ...l, turn, bodies: keep, swallowed: l.swallowed + gone }
}

// A Write replaces the file (its size is the new content); an Edit adds to what was written.
export function noteWrite(l: Ledger, path: string, chars: number, replace = false): Ledger {
  if (!isMemoryPath(path)) return l
  const tokens = estTokens(chars)
  const rest = l.written.filter(w => w.path !== path)
  const prev = l.written.find(w => w.path === path)
  return { ...l, written: [...rest, { path, tokens: (replace ? 0 : prev?.tokens ?? 0) + tokens }].slice(-30) }
}

// The summary is a message (there is no summary string): the one that says the session is being continued, else the longest.
export function summaryTokens(messages: readonly { role: string; text: string }[]): number {
  const said = messages.find(m => /continued from a previous conversation|summary below|conversation summary/i.test(m.text))
  const longest = messages.reduce((a, m) => (m.text.length > a.length ? m.text : a), '')
  return estTokens((said?.text ?? longest).length)
}

export function compacted(l: Ledger, at: number, summary: number, after: number | null): Ledger {
  const bodies: WormBody[] = [{ kind: 'summary', tokens: summary, label: 'the summary' }, ...l.written.map(w => ({ kind: 'memory' as const, tokens: w.tokens, label: w.path.split('/').pop() ?? w.path }))]
  return { ...l, bodies: [], swallowed: 0, written: [], used: after, measuredId: l.nextId, worm: { at, bodies, after } }
}

// ── what the picture shows, on ONE token scale ──
export type CtxView = {
  window: number
  core: number
  hole: number
  bodies: { id: number; kind: BodyKind; tokens: number; age: number }[]
  worm: WormBody[] | null
}
export const HOLE_MAX_PX = 180 // the hole's radius with the whole window inside it (the scripted scene's largest hole)
export const BODY_FLOOR_PX = 2.5 // the only distortion: a body is never drawn smaller than this
export const scalePx = (window: number) => HOLE_MAX_PX / Math.cbrt(Math.max(1000, window))
export const bodyPx = (tokens: number, window: number) => Math.max(BODY_FLOOR_PX, scalePx(window) * Math.cbrt(Math.max(0, tokens)))

export function view(l: Ledger, now: number, wormMs = 40_000): CtxView {
  const window = l.window ?? 200_000
  const drawn = l.bodies.slice(-MAX_DRAWN)
  // only bodies the last measurement already counted are subtracted (otherwise mid-turn items would shrink the hole until the next measure)
  const inFlight = drawn.filter(b => b.id < l.measuredId).reduce((s, b) => s + b.tokens, 0)
  // hole = what is in the window, less the fixed instructions (the core) and what is still falling in
  const measured = l.used != null ? l.used - l.core - inFlight : null
  const hole = Math.max(0, measured ?? l.swallowed)
  return {
    window,
    core: l.core,
    hole,
    bodies: drawn.map(b => ({ id: b.id, kind: b.kind, tokens: b.tokens, age: l.turn - b.turn })),
    worm: l.worm && now - l.worm.at < wormMs ? l.worm.bodies : null,
  }
}
