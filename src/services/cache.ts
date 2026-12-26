import AsyncStorage from '@react-native-async-storage/async-storage'
import { Directory, File, Paths } from 'expo-file-system'

const AUTO_CLEANUP_INTERVAL_MS = 15 * 24 * 60 * 60 * 1000
const LAST_AUTO_CLEANUP_KEY = 'hgt.cache.lastAutoCleanup.v1'
const UPDATE_GRACE_MS = 2 * 60 * 60 * 1000
const DOC_PICKER_GRACE_MS = 24 * 60 * 60 * 1000
const UPLOAD_TEMP_GRACE_MS = 60 * 60 * 1000
const ROOT_STALE_MS = 7 * 24 * 60 * 60 * 1000
const APK_NAME_RE = /\.apk$/i
const UPLOAD_TEMP_NAME_RE = /^\d{13}-/

let autoCleanupBusy = false

function listEntries(dir: Directory): (File | Directory)[] {
  try {
    if (!dir.exists) return []
    return dir.list()
  } catch {
    return []
  }
}

function entrySize(entry: File | Directory): number {
  try {
    return entry.size ?? 0
  } catch {
    return 0
  }
}

function removeEntry(entry: File | Directory): number {
  const size = entrySize(entry)
  try {
    entry.delete()
    return size
  } catch {
    return 0
  }
}

function isOlderThan(file: File, ageMs: number, now: number): boolean {
  const modified = file.lastModified ?? 0
  return !modified || now - modified > ageMs
}

/** 当前应用缓存目录（cacheDirectory）占用的字节数。 */
export function getAppCacheSize(): number {
  try {
    return Paths.cache.size ?? 0
  } catch {
    return 0
  }
}

/**
 * 自动清理可再生成的缓存文件，返回释放的字节数：
 * - 更新安装包（updates/ 与根目录 *.apk）：aggressive 时全部移除；否则仅移除 2 小时前的残留
 * - DocumentPicker 副本：aggressive 时全部移除；否则移除 24 小时前的旧文件
 * - DeepSeek 上传临时文件（根目录「时间戳-文件名」）：aggressive 时清理；否则清理 1 小时前的残留
 * - 其它根目录文件：aggressive 时移除 24 小时前的，否则移除 7 天前的
 */
export function cleanupAppCache(options?: { aggressive?: boolean }): number {
  const aggressive = options?.aggressive === true
  const now = Date.now()
  let freed = 0

  for (const entry of listEntries(new Directory(Paths.cache, 'updates'))) {
    if (!(entry instanceof File)) {
      if (aggressive && (entry.name || '').startsWith('.parts-')) {
        try {
          entry.delete()
        } catch {
          /* 忽略清理失败 */
        }
      }
      continue
    }
    if (aggressive || isOlderThan(entry, UPDATE_GRACE_MS, now)) {
      freed += removeEntry(entry)
    }
  }

  for (const entry of listEntries(new Directory(Paths.cache, 'DocumentPicker'))) {
    if (!(entry instanceof File)) continue
    if (aggressive || isOlderThan(entry, DOC_PICKER_GRACE_MS, now)) {
      freed += removeEntry(entry)
    }
  }

  for (const entry of listEntries(Paths.cache)) {
    if (!(entry instanceof File)) continue
    const name = entry.name || ''
    if (APK_NAME_RE.test(name)) {
      if (aggressive || isOlderThan(entry, UPDATE_GRACE_MS, now)) {
        freed += removeEntry(entry)
      }
      continue
    }
    if (UPLOAD_TEMP_NAME_RE.test(name)) {
      if (aggressive || isOlderThan(entry, UPLOAD_TEMP_GRACE_MS, now)) {
        freed += removeEntry(entry)
      }
      continue
    }
    const maxAge = aggressive ? DOC_PICKER_GRACE_MS : ROOT_STALE_MS
    if (isOlderThan(entry, maxAge, now)) freed += removeEntry(entry)
  }

  return freed
}

/**
 * 每 15 天自动清理一次缓存：启动或回到前台时检查距上次清理是否已满 15 天。
 * aggressive 用于冷启动（可安全清理所有临时文件），前台运行中使用保守规则。
 */
export async function maybeAutoCleanupAppCache(options?: {
  aggressive?: boolean
}): Promise<boolean> {
  if (autoCleanupBusy) return false
  autoCleanupBusy = true
  try {
    const raw = await AsyncStorage.getItem(LAST_AUTO_CLEANUP_KEY)
    const last = Number(raw ?? 0)
    if (
      Number.isFinite(last) &&
      last > 0 &&
      Date.now() - last < AUTO_CLEANUP_INTERVAL_MS
    ) {
      return false
    }
    cleanupAppCache({ aggressive: options?.aggressive === true })
    await AsyncStorage.setItem(LAST_AUTO_CLEANUP_KEY, String(Date.now()))
    return true
  } catch {
    return false
  } finally {
    autoCleanupBusy = false
  }
}

/** 删除旧版本残留的更新安装包（版本号小于当前应用版本时立即移除）。 */
export function cleanupStaleUpdateApks(currentVersionCode: number): number {
  let freed = 0
  const entries: File[] = []
  for (const entry of listEntries(new Directory(Paths.cache, 'updates'))) {
    if (entry instanceof File) entries.push(entry)
  }
  for (const entry of listEntries(Paths.cache)) {
    if (entry instanceof File && APK_NAME_RE.test(entry.name || '')) entries.push(entry)
  }
  for (const entry of entries) {
    const match = (entry.name || '').match(/hugongtong-(\d+)\.apk$/i)
    if (match && Number(match[1]) < currentVersionCode) {
      freed += removeEntry(entry)
    }
  }
  return freed
}

/** 手动清理：删除应用产生的全部缓存文件（不影响登录态、Cookie 与网页 localStorage）。 */
export function clearAppCache(): number {
  let freed = 0
  for (const dirName of ['updates', 'DocumentPicker']) {
    for (const entry of listEntries(new Directory(Paths.cache, dirName))) {
      if (entry instanceof File) {
        freed += removeEntry(entry)
      } else {
        try {
          entry.delete()
        } catch {
          /* 忽略清理失败 */
        }
      }
    }
  }
  for (const entry of listEntries(Paths.cache)) {
    if (entry instanceof File) freed += removeEntry(entry)
  }
  return freed
}

/** 下载新版本前移除旧的更新安装包。 */
export function clearCachedUpdateApks(): number {
  let freed = 0
  for (const entry of listEntries(new Directory(Paths.cache, 'updates'))) {
    if (entry instanceof File) freed += removeEntry(entry)
  }
  for (const entry of listEntries(Paths.cache)) {
    if (entry instanceof File && APK_NAME_RE.test(entry.name || '')) {
      freed += removeEntry(entry)
    }
  }
  return freed
}

function cacheRootUri(): string {
  const uri = Paths.cache.uri
  return uri.endsWith('/') ? uri : `${uri}/`
}

/** 仅允许删除应用缓存目录内的文件，避免误删用户原始文件。 */
export function deleteCacheFile(uri: string | null | undefined): boolean {
  if (!uri) return false
  try {
    if (!uri.startsWith(cacheRootUri())) return false
    const file = new File(uri)
    if (!file.exists) return false
    file.delete()
    return true
  } catch {
    return false
  }
}
