// 题源署名记录的本地持久化：与工作台主数据分开存放，
// 签发视图与学校取件入口读取同一个 key、同一份状态。

import { buildScenario, type ScenarioCheckpoint } from './fixtures'
import { ATTRIBUTION_STORAGE_KEY, createEmptyState } from './model'
import type { AttributionState } from './types'

let memoryState: AttributionState | null = null

function clone<T>(value: T): T {
  // 同上：JSON 往返以兼容 Vue 响应式代理，且署名状态本身可 JSON 序列化。
  return JSON.parse(JSON.stringify(value)) as T
}

function readStorage(): AttributionState | null {
  if (typeof window === 'undefined' || !window.localStorage) return null
  try {
    const raw = window.localStorage.getItem(ATTRIBUTION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AttributionState
    if (parsed?.version !== 1 || !Array.isArray(parsed.sources)) return null
    return parsed
  } catch {
    return null
  }
}

function writeStorage(state: AttributionState): void {
  memoryState = clone(state)
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(state))
  }
}

/**
 * 读取当前署名状态。首次打开时播种「完整叙事基线」合成场景
 * （GA-Q01 的两条来源、原题/扩展段、早期回执、首次开工凭据）。
 */
export function loadAttributionState(): AttributionState {
  if (memoryState) return clone(memoryState)
  const stored = readStorage()
  if (stored) {
    memoryState = clone(stored)
    return clone(stored)
  }
  const seeded = buildScenario('early')
  writeStorage(seeded)
  return clone(seeded)
}

/** 落盘并返回新副本，供视图刷新。 */
export function persistAttributionState(state: AttributionState): AttributionState {
  writeStorage(state)
  return clone(state)
}

/** 载入指定合成核对场景（会覆盖当前署名记录）。 */
export function loadScenarioCheckpoint(checkpoint: ScenarioCheckpoint): AttributionState {
  const next = buildScenario(checkpoint)
  writeStorage(next)
  return clone(next)
}

/** 清空全部署名记录。 */
export function clearAttributionState(): AttributionState {
  const next = createEmptyState()
  writeStorage(next)
  return clone(next)
}

export function attributionStorageKey(): string {
  return ATTRIBUTION_STORAGE_KEY
}
