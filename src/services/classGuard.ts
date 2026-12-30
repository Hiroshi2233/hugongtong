import { requireOptionalNativeModule } from 'expo-modules-core'
import type { Course, ScheduleSettings } from '../types'
import {
  DEFAULT_GUARD_SETTINGS,
  GUARD_LEADS,
  buildGuardPlan,
  emptyGuardPlan,
  type GuardSettings,
} from '../utils/classGuardPlan'
import { loadJson, saveJson } from './storage'

/**
 * 「上课静音 / 课前提醒」的 JS 侧胶水。
 * 真正的计时、切铃声、发通知都在原生 ClassGuard 模块里，这样退到后台也能工作。
 */

export const GUARD_SETTINGS_KEY = 'hgt.classguard.v1'

interface GuardNativeModule {
  getState(): Promise<GuardState>
  applyPlan(plan: string): Promise<boolean>
  openDndSettings(): Promise<boolean>
  openNotificationSettings(): Promise<boolean>
  openBatterySettings(): Promise<boolean>
  requestNotificationPermission(): Promise<boolean>
}

export interface GuardState {
  /** 有没有「免打扰访问」权限（切换铃声模式需要） */
  dnd: boolean
  /** 通知是否可用 */
  notify: boolean
  /** 是否在电池优化白名单里 */
  battery: boolean
  /** AudioManager 的 ringerMode：0 静音 / 1 振动 / 2 响铃 */
  ringerMode: number
  /** 守护服务是否在运行 */
  running: boolean
  /** 用户有没有打开任一个开关 */
  enabled: boolean
}

const nativeModule = requireOptionalNativeModule<GuardNativeModule>('ClassGuard')

export const guardSupported = Boolean(nativeModule)

export async function getGuardState(): Promise<GuardState | null> {
  if (!nativeModule) return null
  try {
    return await nativeModule.getState()
  } catch {
    return null
  }
}

export async function loadGuardSettings(): Promise<GuardSettings> {
  const saved = await loadJson<Partial<GuardSettings>>(GUARD_SETTINGS_KEY)
  const merged: GuardSettings = { ...DEFAULT_GUARD_SETTINGS, ...(saved ?? {}) }
  if (!GUARD_LEADS.includes(merged.leadMin)) {
    merged.leadMin = DEFAULT_GUARD_SETTINGS.leadMin
  }
  if (typeof merged.pausedDate !== 'string') merged.pausedDate = ''
  return merged
}

export async function saveGuardSettings(settings: GuardSettings): Promise<void> {
  await saveJson(GUARD_SETTINGS_KEY, settings)
}

export async function applyGuardPlan(settings: GuardSettings): Promise<void> {
  if (!nativeModule) return
  try {
    await nativeModule.applyPlan(JSON.stringify(emptyGuardPlan(settings)))
  } catch {
    /* 原生侧不可用时不影响设置保存 */
  }
}

/** 重新生成整学期计划并交给原生服务 */
export async function syncGuard(
  settings: GuardSettings,
  courses: Course[],
  schedule: ScheduleSettings,
  semesterStart: string,
): Promise<void> {
  if (!nativeModule) return
  try {
    const plan = buildGuardPlan(courses, schedule, semesterStart, settings)
    await nativeModule.applyPlan(JSON.stringify(plan))
  } catch {
    /* 计划写入失败不打断设置页 */
  }
}

export async function openGuardDndSettings(): Promise<void> {
  await nativeModule?.openDndSettings().catch(() => undefined)
}

export async function openGuardNotificationSettings(): Promise<void> {
  await nativeModule?.openNotificationSettings().catch(() => undefined)
}

export async function openGuardBatterySettings(): Promise<void> {
  await nativeModule?.openBatterySettings().catch(() => undefined)
}

export async function requestGuardNotificationPermission(): Promise<boolean> {
  if (!nativeModule) return false
  try {
    return await nativeModule.requestNotificationPermission()
  } catch {
    return false
  }
}
