// Types for lib/own-options.mjs, as the hooks module uses it.
export const LEGACY_ID: string
export function pluginId(root: string, enabled?: Record<string, unknown>): string
export function ownOptions(settings: Record<string, unknown> | undefined, id?: string | null): { slide?: unknown; slideTo?: unknown; keepalive?: unknown }
