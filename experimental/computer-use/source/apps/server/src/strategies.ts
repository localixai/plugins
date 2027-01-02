/**
 * Each system this plugin works, and how its strategy is reached: one entry a system, and no other place names one. A system with none
 * has no tool.
 */
import { MACOS } from '@computer-use/macos'
import type { System } from '@computer-use/tool'

import { macHelper } from './macos-helper.ts'
import type { Strategy } from './strategy.ts'

interface Known {
  readonly system: System
  readonly begin: () => Strategy
}

const STRATEGIES: Readonly<Partial<Record<NodeJS.Platform, Known>>> = {
  darwin: { system: MACOS, begin: macHelper },
}

export const strategyOf = (platform: NodeJS.Platform): Known | null => STRATEGIES[platform] ?? null
