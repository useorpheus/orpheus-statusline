/** One rate-limit window as the engine reports it (SessionRateLimit). */
export type Limit = { kind: string; percentUsed: number; resetsAt?: string }

declare module 'claude-code' {
  interface PluginState {
    'orpheus-statusline': { limits: Shaped<Limit[]>; hasReply: boolean }
  }
}
