export type SceneKind = 'space' | 'snow' | 'reef'

declare module 'claude-code' {
  interface PluginState {
    'snow-globe': {
      fill: number | null
      kind: SceneKind
    }
  }
}
