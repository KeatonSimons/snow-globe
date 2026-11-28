export type SceneKind = 'space' | 'snow' | 'reef'
// Mirrors hooks/ledger.ts (the contract must be self-contained).
export type BodyKind = 'planet' | 'star' | 'gas' | 'dust' | 'comet'
export type Ledger = {
  turn: number; nextId: number
  bodies: { id: number; kind: BodyKind; tokens: number; turn: number; label: string }[]
  log: { kind: BodyKind; tokens: number }[]
  swallowed: number; core: number; used: number | null; measuredId: number; window: number | null
  written: { path: string; tokens: number }[]
  worm: { at: number; bodies: { kind: 'summary' | 'memory'; tokens: number; label: string }[]; after: number | null } | null
}

declare module 'claude-code' {
  interface PluginState {
    'snow-globe': {
      fill: number | null
      kind: SceneKind
      ledger: Shaped<Ledger | null>
    }
  }
}
