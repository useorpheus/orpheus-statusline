export type Tone = 'plain' | 'dim' | 'warn' | 'error'
export type Piece = { text: string; tone: Tone }
export type Limit = { kind: string; percentUsed: number; resetsAt?: string }
export type RowInput = { rateLimits: readonly Limit[]; hasReply: boolean; nowMs: number; columns: number; hour24?: boolean; tz?: string }
export function pctOf(v: number): number
export function levelOf(p: number): Tone
export function windowsOf(rateLimits: readonly Limit[], nowMs: number): { five: { p: number; at: number | null } | null; week: { p: number; at: number | null } | null }
export function systemUses24h(): boolean
export function clock(ms: number, h24: boolean, tz?: string): string
export function meter(p: number, cells?: number): { used: string; rest: string }
export function plain(pcs: readonly Piece[]): string
export function usageRow(o: RowInput): Piece[]
export function showsUsage(text: string | null | undefined): boolean
export function usageDetail(o: Omit<RowInput, 'columns'>): string
export const ABOUT_URL: string
export const ABOUT: string
